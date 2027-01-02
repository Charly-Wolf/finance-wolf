<script setup lang="ts">
import { useToday } from '../composables/useToday'
import {
  PERSON_NAMES,
  OTHER_GROUP,
  type CategoryGroup,
  isCommonForeignAccount,
  isOwnCommonAccount,
  rotationBearer,
  type Currency,
  type IouDeltas,
  type LiveOpening,
  type Person,
} from '@finance-wolf/shared'
import { computed, nextTick, ref, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { focusFirstInvalid } from '../lib/focusFirstInvalid'
import { useBeforeOpening } from '../composables/useBeforeOpening'
import { useViewer } from '../composables/useViewer'
import { accountBrand, accountKey, accountMessage } from '../lib/accounts'
import { fetchRotationTurn, type Account } from '../lib/api'
import { debtPhrase } from '../lib/debtWording'
import { presetIouDelta } from '../lib/iouEffect'
import { minorToAmountInput, parseAmountMinor } from '../lib/money'
import type { Prefill } from '../lib/prefill'
import type { MovementValues, QuickAddPreset } from '../lib/quickAdd'
import { suggestedDescription } from '../lib/suggestedDescription'
import type { TurnChoice } from '../lib/turn'
import AccountTiles from './AccountTiles.vue'
import PersonInitials from './PersonInitials.vue'
import PersonChoice from './PersonChoice.vue'
import BeforeOpeningQuestion from './BeforeOpeningQuestion.vue'
import IouEffect from './IouEffect.vue'
import TurnSelect from './TurnSelect.vue'
import CategoryPicker, { type PickerGroup } from './CategoryPicker.vue'
import { categoryLook } from './categoryLook'
import AmountInput from './AmountInput.vue'
import FieldError from './FieldError.vue'
import FieldMark, { type Mark } from './FieldMark.vue'
import NewCategorySheet from './NewCategorySheet.vue'

// `initial` is read once: mount the form again to edit another movement. A new movement is of
// the `kind` given ('draw' takes money from the common account). An edited one has no kind: an
// expense can still become a withdrawal and back.
const props = defineProps<{
  accounts: Account[]
  initial?: MovementValues | undefined
  /** Fields a message filled, read once like `initial`, for the `kind` given. */
  prefill?: Prefill | undefined
  kind?: 'expense' | 'income' | 'draw' | undefined
  showEur?: boolean
  /** Given, an earlier date asks whether the opening had the movement. */
  opening?: LiveOpening | null | undefined
  /** The debt the movement changes; without it a change is not worded. */
  debt?: IouDeltas | undefined
  /** The parent shows the debt line, from `effect`. */
  effectOutside?: boolean
}>()
const emit = defineEmits<{ dirty: [value: boolean] }>()
const { t } = useI18n()
const { me, otherName } = useViewer()
const currencies: Currency[] = ['ARS', 'USD', 'EUR']
// `mine` is stored as Carlos's and `hers` as Daniela's: the viewer's own goes first.
const draws = computed<QuickAddPreset[]>(() =>
  me.value === 'C' ? ['pool-to-me', 'pool-to-her'] : ['pool-to-her', 'pool-to-me'],
)
const presets = computed<QuickAddPreset[]>(() => {
  if (props.kind === 'draw') return draws.value
  const splits: QuickAddPreset[] = [
    ...(me.value === 'C' ? (['mine', 'hers'] as const) : (['hers', 'mine'] as const)),
    'shared',
  ]
  // There is a fund to take from only where the pool holds money.
  return initial && poolAccounts.value.length ? [...splits, ...draws.value] : splits
})
/** Taking money, "for whom" names a person, the viewer as "me". */
const isOwnDraw = (option: QuickAddPreset) => option === draws.value[0]

function presetDetail(option: QuickAddPreset): string {
  if (props.kind !== 'draw') return t(`quickAdd.presetDetails.${option}`)
  return t(`turn.${option === 'pool-to-me' ? 'C' : 'D'}`)
}

function presetLabel(option: QuickAddPreset): string {
  if (option === 'mine') return PERSON_NAMES.C
  if (option === 'hers') return PERSON_NAMES.D
  if (option === 'shared') return t('quickAdd.presets.shared')
  return t('quickAdd.presets.forMe')
}

/** A label that names someone: their initials take the place of the name. */
function namedPreset(option: QuickAddPreset): { key: string; person: Person } | undefined {
  if (props.kind === 'draw') {
    if (isOwnDraw(option)) return undefined
    return { key: 'quickAdd.presets.forThem', person: me.value === 'C' ? 'D' : 'C' }
  }
  if (option === 'pool-to-me') return { key: `quickAdd.presets.${option}`, person: 'C' }
  if (option === 'pool-to-her') return { key: `quickAdd.presets.${option}`, person: 'D' }
  return undefined
}

/** Who an expense is for, shown by their initials; money taken names the person in words. */
function presetPeople(option: QuickAddPreset): Person[] | undefined {
  if (option === 'mine') return ['C']
  if (option === 'hers') return ['D']
  if (option === 'shared') return ['C', 'D']
  return undefined
}

const initial = props.initial
const transfer = initial && 'poolAccountId' in initial ? initial : undefined
const expense = initial && 'fundingAccountId' in initial ? initial : undefined
const received = initial && 'receivingAccountId' in initial ? initial : undefined
/** The category of the entry being corrected. */
const ownCategory = props.accounts.find(
  (account) => account.id === expense?.categoryAccountId,
)?.category

const prefill = props.prefill
const currency = ref<Currency>(initial?.currency ?? prefill?.currency ?? 'ARS')
const presetOfKind: Record<NonNullable<typeof props.kind>, QuickAddPreset> = {
  expense: 'shared',
  income: 'shared-income',
  draw: draws.value[0]!,
}
const preset = ref<QuickAddPreset>(
  initial?.preset ?? prefill?.preset ?? presetOfKind[props.kind ?? 'expense'],
)
/** The kind whose "for whom" the message did not say: nothing is chosen there. */
const unchosen = ref(
  prefill && prefill.kind !== 'income' && !prefill.preset ? prefill.kind : undefined,
)
const presetMissing = computed(() => unchosen.value !== undefined && unchosen.value === props.kind)
const amountMinorGiven = initial?.amountMinor ?? prefill?.amountMinor
const amount = ref(amountMinorGiven === undefined ? '' : minorToAmountInput(amountMinorGiven))
// What it was is written for one kind: switching does not carry it over. Null until typed, so
// that a suggestion never replaces it.
const typed = ref({
  expense: initial?.description ?? null,
  income: null as string | null,
  draw: null as string | null,
})
const description = computed({
  get: () => typed.value[props.kind ?? 'expense'] ?? suggested.value,
  set: (next) => {
    typed.value[props.kind ?? 'expense'] = next
  },
})
const { today, refreshToday } = useToday()
const date = ref(initial?.date ?? prefill?.date ?? today.value)
const fundingAccountId = ref(expense?.fundingAccountId ?? '')
const categoryAccountId = ref(expense?.categoryAccountId ?? '')
const poolAccountId = ref(transfer?.poolAccountId ?? '')
const recipientAccountId = ref(transfer?.recipientAccountId ?? '')
const receivingAccountId = ref(received?.receivingAccountId ?? '')
const before = useBeforeOpening(
  () => date.value,
  () => props.opening,
  initial?.beforeOpening,
)
const { answer, openingDate } = before
const incomeAccountId = ref(received?.incomeAccountId ?? '')

const isIncome = computed(() => preset.value === 'shared-income')
/** The accounts read after creating a category here, until the parent gives others. */
const reread = ref<Account[]>()
const allAccounts = computed(() => reread.value ?? props.accounts)
watch(
  () => props.accounts,
  () => (reread.value = undefined),
)
/** The currencies the common account holds: money is only taken from those. */
const poolCurrencies = computed(() =>
  currencies.filter((code) =>
    allAccounts.value.some(
      (account) =>
        !account.archived &&
        account.kind === 'asset' &&
        account.owner === 'P' &&
        account.currency === code &&
        !isCommonForeignAccount(account),
    ),
  ),
)
// Income is in pesos or dollars; a currency picked for another kind is kept for later.
const activeCurrency = computed<Currency>(() => {
  if (props.kind === 'draw' && !poolCurrencies.value.includes(currency.value)) return 'ARS'
  return isIncome.value && currency.value === 'EUR' ? 'ARS' : currency.value
})
const offeredCurrencies = computed(() => {
  if (props.kind === 'draw') return poolCurrencies.value
  const euros = !isIncome.value && (props.showEur || initial?.currency === 'EUR')
  return currencies.filter((code) => code !== 'EUR' || euros)
})

if (!initial) {
  watch(
    () => props.kind ?? 'expense',
    (next, previous) => {
      presetOfKind[previous] = preset.value
      preset.value = presetOfKind[next]
    },
  )
}

const isPoolTransfer = computed(
  () => preset.value === 'pool-to-me' || preset.value === 'pool-to-her',
)
const eligibleAccounts = computed(() =>
  allAccounts.value.filter(
    (account) =>
      !account.archived &&
      account.currency === activeCurrency.value &&
      !isCommonForeignAccount(account),
  ),
)
// Only what the viewer uses; an entry being corrected keeps its own.
const categoryAccounts = computed(() =>
  eligibleAccounts.value.filter(
    (account) =>
      account.kind === 'expense' &&
      (!account.category?.usedBy ||
        account.category.usedBy === me.value ||
        (account.category.name === ownCategory?.name &&
          account.category.group === ownCategory.group)),
  ),
)
const categoryGroupOptions = computed(() => {
  const all = categoryAccounts.value
  const name = (account: Account) => account.category?.name ?? account.code
  // In the order the groups were created, "other" last.
  const order = new Map<CategoryGroup, { name: string; place: number }>()
  for (const { category } of all) {
    if (!category) continue
    const place = category.group === OTHER_GROUP ? Infinity : (category.groupOrder ?? 0)
    order.set(category.group, { name: category.groupName ?? category.group, place })
  }
  return [...order]
    .sort(([, a], [, b]) => a.place - b.place)
    .map(([group, { name: groupName }]) => ({
      group,
      name: groupName,
      options: all
        .filter((account) => account.category?.group === group)
        .map((account) => {
          // The closed list shows no group, so a name used twice carries it.
          const twice = all.some(
            (other) => other.id !== account.id && other.category?.name === account.category?.name,
          )
          const suffix = twice ? ` · ${groupName}` : ''
          return { id: account.id, label: `${name(account)}${suffix}` }
        })
        .sort((a, b) => a.label.localeCompare(b.label, 'es')),
    }))
    .filter((entry) => entry.options.length > 0)
})
const uncategorised = computed(() => categoryAccounts.value.filter((account) => !account.category))
// Only income that belongs to both: the household's own concepts.
const incomeAccounts = computed(() =>
  eligibleAccounts.value
    .filter((account) => account.kind === 'income' && account.code.startsWith('P:'))
    .sort((a, b) => incomeLabel(a).localeCompare(incomeLabel(b), 'es')),
)
/** The accounts an entry being edited used: they stay on offer. */
const usedIds = [
  expense?.fundingAccountId,
  received?.receivingAccountId,
  transfer?.poolAccountId,
  transfer?.recipientAccountId,
]
const isPlaceholder = (account: Account) => accountKey(account.code) === 'carlosUnreconciled'
// The common account first; then each one's dollars, the viewer's before the other's, Carlos, Daniela.
const fundingAccounts = computed(() => {
  const rank = (account: Account) => {
    if (isOwnCommonAccount(account)) return account.owner === me.value ? 1 : 2
    return { P: 0, C: 3, D: 4 }[account.owner ?? 'D']
  }
  const assets = eligibleAccounts.value.filter((account) => account.kind === 'asset')
  // Carlos's placeholder is offered only where Carlos has nothing else, as with euros.
  const hasOwn = assets.some((account) => account.owner === 'C' && !isPlaceholder(account))
  return assets
    .filter((account) => !isPlaceholder(account) || !hasOwn || usedIds.includes(account.id))
    .sort((a, b) => rank(a) - rank(b))
})
const isForeign = computed(() => activeCurrency.value !== 'ARS')
const poolAccounts = computed(() =>
  fundingAccounts.value.filter((account) => account.owner === 'P'),
)
const recipientAccounts = computed(() =>
  fundingAccounts.value.filter(
    (account) => account.owner === (preset.value === 'pool-to-me' ? 'C' : 'D'),
  ),
)

/** Fields a message left out: they stay blank until picked. */
const leftBlank = new Set<Ref<string>>()
const staysBlank = (field: Ref<string>) => leftBlank.has(field) && !field.value

function selectDefaults() {
  const set = (field: Ref<string>, fallback: () => string) => {
    if (!staysBlank(field)) field.value = fallback()
  }
  set(categoryAccountId, defaultCategoryId)
  set(fundingAccountId, defaultAssetId)
  set(poolAccountId, () => poolAccounts.value[0]?.id ?? '')
  set(recipientAccountId, () => recipientAccounts.value[0]?.id ?? '')
  set(receivingAccountId, defaultAssetId)
  set(incomeAccountId, defaultConceptId)
}

/** The pool, or else the viewer's own: who it was for never says who paid. */
function defaultAssetId() {
  const find = (owner: Account['owner']) =>
    fundingAccounts.value.find((account) => account.owner === owner)
  return (find('P') ?? find(me.value) ?? fundingAccounts.value[0])?.id ?? ''
}

/** A concept is one account per currency, so the choice carries over by name. */
let chosenConcept: string | undefined

function defaultConceptId() {
  const chosen = incomeAccounts.value.find(
    (account) => chosenConcept && account.concept?.name === chosenConcept,
  )
  if (chosen) return chosen.id
  const rent = incomeAccounts.value.find((account) => account.code.startsWith('P:Rent'))
  return (rent ?? incomeAccounts.value[0])?.id ?? ''
}

/** The same category in the active currency, or else none: it is never chosen for the user. */
function defaultCategoryId() {
  const current = allAccounts.value.find((account) => account.id === categoryAccountId.value)
  const wanted = current?.category ?? chosenCategory
  const twin = categoryAccounts.value.find(
    (account) =>
      wanted && account.category?.group === wanted.group && account.category?.name === wanted.name,
  )
  return twin?.id ?? ''
}

/** Switching the kind must not undo a choice: only what is blank or no longer fits gets a default. */
function fillMissing() {
  const fill = (selected: Ref<string>, options: Account[], fallback: () => string) => {
    if (staysBlank(selected)) return
    if (!options.some((account) => account.id === selected.value)) selected.value = fallback()
  }
  if (isIncome.value) {
    fill(receivingAccountId, fundingAccounts.value, defaultAssetId)
    fill(incomeAccountId, incomeAccounts.value, defaultConceptId)
  } else if (isPoolTransfer.value) {
    fill(poolAccountId, poolAccounts.value, () => poolAccounts.value[0]?.id ?? '')
    fill(recipientAccountId, recipientAccounts.value, () => recipientAccounts.value[0]?.id ?? '')
  } else {
    fill(categoryAccountId, categoryAccounts.value, defaultCategoryId)
    fill(fundingAccountId, fundingAccounts.value, defaultAssetId)
  }
}

/** When editing, defaults would silently change the entry: blank what no longer fits instead. */
function keepValid() {
  const keep = (selected: Ref<string>, options: Account[]) => {
    if (!options.some((account) => account.id === selected.value)) selected.value = ''
  }
  // Only the fields on screen, so switching back and forth keeps the hidden ones.
  if (isIncome.value) {
    keep(receivingAccountId, fundingAccounts.value)
    keep(incomeAccountId, incomeAccounts.value)
  } else if (isPoolTransfer.value) {
    keep(poolAccountId, poolAccounts.value)
    keep(recipientAccountId, recipientAccounts.value)
  } else {
    keep(categoryAccountId, categoryAccounts.value)
    keep(fundingAccountId, fundingAccounts.value)
  }
}

function isArchived(id: string | undefined): boolean {
  return allAccounts.value.some((account) => account.id === id && account.archived)
}

/** A field on screen is blank because the account the entry used there is archived. */
const needsAccount = computed(() => {
  const fields = isIncome.value
    ? [
        [received?.receivingAccountId, receivingAccountId.value],
        [received?.incomeAccountId, incomeAccountId.value],
      ]
    : isPoolTransfer.value
      ? [
          [transfer?.poolAccountId, poolAccountId.value],
          [transfer?.recipientAccountId, recipientAccountId.value],
        ]
      : [
          [expense?.fundingAccountId, fundingAccountId.value],
          [expense?.categoryAccountId, categoryAccountId.value],
        ]
  return fields.some(([original, selected]) => !selected && isArchived(original))
})

let chosenCategory: Account['category']

watch([activeCurrency, preset], ([nextCurrency, next], [previousCurrency, previous]) => {
  if (initial) return keepValid()
  const concept = allAccounts.value.find((account) => account.id === incomeAccountId.value)?.concept
  chosenConcept = concept?.name ?? chosenConcept
  const kindOf = (value: QuickAddPreset) =>
    value === 'shared-income' ? 'income' : value.startsWith('pool-') ? 'draw' : 'expense'
  const kindChanged = kindOf(next) !== kindOf(previous)
  if (kindChanged) return fillMissing()
  if (nextCurrency !== previousCurrency && isIncome.value) {
    // Only the income side: what was chosen for an expense stays.
    receivingAccountId.value = defaultAssetId()
    incomeAccountId.value = defaultConceptId()
  } else if (nextCurrency !== previousCurrency) {
    // A category is one account per currency, so the choice carries over.
    const current = allAccounts.value.find((account) => account.id === categoryAccountId.value)
    // Kept while passing through a currency without categories.
    chosenCategory = current?.category ?? chosenCategory
    selectDefaults()
  }
})
// Accounts may arrive after the form is shown.
watch(() => props.accounts, initial ? keepValid : selectDefaults, { immediate: true })

/** Over the defaults: what the message said, and blank what it should have said. */
function applyPrefill(given: Prefill) {
  const put = (field: Ref<string>, id: string | undefined, options: Account[]) => {
    const offered = options.some((account) => account.id === id)
    field.value = offered ? id! : ''
    if (!offered) leftBlank.add(field)
  }
  if (given.kind === 'income') {
    put(receivingAccountId, given.receivingAccountId, fundingAccounts.value)
    put(incomeAccountId, given.categoryAccountId, incomeAccounts.value)
  } else if (given.kind === 'expense') {
    put(fundingAccountId, given.fundingAccountId, fundingAccounts.value)
    put(categoryAccountId, given.categoryAccountId, categoryAccounts.value)
  } else {
    // A transfer keeps the usual accounts unless one was named.
    if (given.poolAccountId) put(poolAccountId, given.poolAccountId, poolAccounts.value)
    if (given.recipientAccountId) {
      put(recipientAccountId, given.recipientAccountId, recipientAccounts.value)
    }
  }
}
if (prefill) applyPrefill(prefill)

// A new expense paid by turns suggests its split from the paying account (technical plan §1.3).
const isByTurns = computed(
  () =>
    !initial &&
    !isIncome.value &&
    !isPoolTransfer.value &&
    categoryAccounts.value.some(
      (account) => account.id === categoryAccountId.value && account.category?.turns,
    ),
)
const month = computed(() => date.value.slice(0, 7))
/** The stored turn of `month`: undefined while loading. */
const monthTurn = ref<TurnChoice | undefined>()
const turnFailed = ref(false)
/** Replaces the stored turn for this movement only. */
const pickedTurn = ref<TurnChoice>('')
const turn = computed<TurnChoice>({
  get: () => pickedTurn.value || monthTurn.value || '',
  set: (next) => {
    pickedTurn.value = next
    splitChosen.value = false
    applySuggestion()
  },
})

// Asked once per month, when an expense paid by turns first needs it.
let askedMonth = ''
let shownMonth = ''

watch(
  [isByTurns, month],
  async ([byTurns, next]) => {
    if (next !== shownMonth) {
      shownMonth = next
      askedMonth = ''
      pickedTurn.value = ''
      monthTurn.value = undefined
      turnFailed.value = false
    }
    if (!byTurns || !next || askedMonth === next) return
    askedMonth = next
    turnFailed.value = false
    try {
      const responsible = await fetchRotationTurn(next)
      if (askedMonth === next) monthTurn.value = responsible ?? 'none'
    } catch {
      if (askedMonth !== next) return
      turnFailed.value = true
      // Ask again the next time the turn is needed.
      askedMonth = ''
    }
  },
  { immediate: true },
)

const suggestion = computed<QuickAddPreset | undefined>(() => {
  if (!isByTurns.value) return undefined
  const payer = fundingAccounts.value.find(
    (account) => account.id === fundingAccountId.value,
  )?.owner
  // The pool is 50/50 whoever's turn it is.
  if (payer === 'P') return 'shared'
  if (!payer || !turn.value) return undefined
  const bearer = rotationBearer(payer, turn.value === 'none' ? null : turn.value)
  if (!bearer) return 'shared'
  return bearer === 'C' ? 'mine' : 'hers'
})

const splitChosen = ref(!!prefill?.preset)
let beforeSuggestion: QuickAddPreset | undefined
let beforeUnchosen: typeof unchosen.value

function applySuggestion() {
  if (splitChosen.value || initial || isIncome.value || isPoolTransfer.value) return
  if (suggestion.value) {
    if (beforeSuggestion === undefined) {
      beforeSuggestion = preset.value
      beforeUnchosen = unchosen.value
    }
    preset.value = suggestion.value
    unchosen.value = undefined
  } else if (beforeSuggestion) {
    // Also with turns: a suggestion from another month must not outlive its turn.
    preset.value = beforeSuggestion
    unchosen.value = beforeUnchosen
    beforeSuggestion = undefined
  }
}

watch([isByTurns, suggestion], applySuggestion, { immediate: true })

/** The turn is on screen only while it changes the split, or to undo what was picked in it. */
const showTurn = computed(() => {
  if (!isByTurns.value) return false
  if (turnFailed.value) return true
  if (splitChosen.value) return false
  // Saving waits for the turn, so it is on screen to be picked.
  if (!turn.value && !suggestion.value) return true
  return !!pickedTurn.value || suggestion.value === 'mine' || suggestion.value === 'hers'
})
const turnHint = computed(() => {
  const bearer = suggestion.value
  if (splitChosen.value || (bearer !== 'mine' && bearer !== 'hers')) return undefined
  const person = bearer === 'mine' ? 'C' : 'D'
  if (person !== me.value) return t('turn.theirs', { name: otherName.value })
  const payer = fundingAccounts.value.find((account) => account.id === fundingAccountId.value)
  return t(payer?.owner === me.value ? 'turn.minePaid' : 'turn.mine')
})

/** A split picked by hand stands. It never changes the chosen accounts. */
function choosePreset(next: QuickAddPreset) {
  // For whom money is taken says nothing about how an expense is split.
  if (!next.startsWith('pool-')) {
    splitChosen.value = true
    beforeSuggestion = undefined
  }
  unchosen.value = undefined
  preset.value = next
  if (!initial) fillMissing()
}

function accountLabel(account: Account): string {
  const key = accountKey(account.code)
  if (isForeign.value && isOwnCommonAccount(account)) {
    return account.owner === me.value
      ? t('quickAdd.myDollars')
      : t('quickAdd.theirDollars', { name: otherName.value })
  }
  // The unreconciled accounts are each one's money outside a named bank.
  const hers = key === 'danielaUnreconciled'
  const placeholder = key === 'carlosUnreconciled'
  // Offered only because the entry being edited used it: it is not where Carlos pays from.
  const hasOwn = fundingAccounts.value.some((other) => other.owner === 'C' && !isPlaceholder(other))
  if (placeholder && hasOwn) return t('quickAdd.accounts.unreconciled')
  if ((hers && account.currency !== 'ARS') || placeholder) {
    const own = me.value === (hers ? 'D' : 'C')
    const kind = own ? 'mine' : 'theirs'
    return t(`quickAdd.cash.${kind}.${account.currency}`, { name: otherName.value })
  }
  const message = accountMessage('quickAdd', account.code, me.value)
  return message ? t(message) : account.code
}

function incomeLabel(account: Account): string {
  return account.concept?.name ?? account.code
}

const suggested = computed(() => {
  if (initial || isPoolTransfer.value) return ''
  const chosen = isIncome.value ? incomeAccountId.value : categoryAccountId.value
  const account = allAccounts.value.find((item) => item.id === chosen)
  const found = suggestedDescription(account?.code, date.value)
  if (!found) return ''
  const { category } = account!
  // "Otros" names no place.
  const group = category && category.group !== OTHER_GROUP ? (category.groupName ?? '') : ''
  const text = t(`quickAdd.suggested.${found.key}`, { group, period: found.period })
  return text.replace(/\s+/g, ' ')
})

// An emptied field takes the next suggestion, not the one that was just deleted.
watch(suggested, () => {
  const kind = props.kind ?? 'expense'
  if (!initial && !typed.value[kind]?.trim()) typed.value[kind] = null
})

function tiles(list: Account[]) {
  return list.map((account) => ({
    id: account.id,
    label: accountLabel(account),
    ...accountBrand(account.code),
  }))
}

/** The preset and its accounts, whether or not all of them are chosen yet. */
function selection() {
  if (preset.value === 'shared-income') {
    return {
      preset: preset.value,
      receivingAccountId: receivingAccountId.value,
      incomeAccountId: incomeAccountId.value,
    }
  }
  if (preset.value === 'pool-to-me' || preset.value === 'pool-to-her') {
    return {
      preset: preset.value,
      poolAccountId: poolAccountId.value,
      recipientAccountId: recipientAccountId.value,
    }
  }
  return {
    preset: preset.value,
    fundingAccountId: fundingAccountId.value,
    categoryAccountId: categoryAccountId.value,
  }
}

const effectLabel = computed(() => {
  const amountMinor = parseAmountMinor(amount.value)
  if (amountMinor === undefined || presetMissing.value) return undefined
  const chosen = selection()
  let accounts: Parameters<typeof presetIouDelta>[1] = allAccounts.value
  // Which category it is never changes the debt: a stand-in answers until one is chosen.
  if ('categoryAccountId' in chosen && !chosen.categoryAccountId) {
    chosen.categoryAccountId = 'no-category'
    const standIn = { id: 'no-category', kind: 'expense' as const, owner: null }
    accounts = [...accounts, { ...standIn, currency: activeCurrency.value }]
  }
  const delta = presetIouDelta({ ...chosen, amountMinor, currency: activeCurrency.value }, accounts)
  if (delta === undefined) return undefined
  if (delta === 0) return t('quickAdd.effect.none')
  const currency = activeCurrency.value
  const before = props.debt?.[currency]
  return before === undefined ? undefined : debtPhrase(t, me.value, before, delta, currency)?.text
})

// What is shown under the debt line, also by a parent that keeps it next to its save button.
const effect = computed(() => {
  if (answer.value === 'included' && openingDate.value) return t('beforeOpening.noEffect')
  return unanswered.value ? undefined : effectLabel.value
})

/** Saving was tried: from then on each missing field says so, until it is corrected. */
const checked = ref(false)
const root = ref<HTMLElement | null>(null)
watch(
  () => props.kind,
  () => (checked.value = false),
)

type Field =
  | 'amount'
  | 'before'
  | 'description'
  | 'date'
  | 'category'
  | 'concept'
  | 'funding'
  | 'receiving'
  | 'pool'
  | 'recipient'
  | 'turn'
  | 'preset'

function missing(): Partial<Record<Field, string>> {
  const found: Partial<Record<Field, string>> = {}
  const need = (field: Field, ok: unknown, message: string = field) => {
    if (!ok) found[field] = t(`quickAdd.missing.${message}`)
  }
  need('amount', parseAmountMinor(amount.value) !== undefined)
  need('description', description.value.trim())
  need('date', date.value)
  // Its message is written by the question itself.
  need('before', before.mark.value)
  // The browser does not check the range: the form turns its own checks off.
  if (date.value > today.value) need('date', false, 'future')
  if (isIncome.value) {
    need('concept', incomeAccountId.value)
    need('receiving', receivingAccountId.value, 'account')
  } else if (isPoolTransfer.value) {
    need('preset', !presetMissing.value)
    need('pool', poolAccountId.value, 'account')
    need('recipient', recipientAccountId.value, 'account')
  } else {
    need('preset', !presetMissing.value)
    need('category', categoryAccountId.value)
    need('funding', fundingAccountId.value, 'account')
    // Saving before the turn arrives would keep a split the account does not call for.
    const waiting = isByTurns.value && !splitChosen.value && !turn.value && !turnFailed.value
    need('turn', !waiting || suggestion.value)
  }
  return found
}
const errors = computed(() => (checked.value ? missing() : {}))

/** Marks what is missing; true when something is. */
function showErrors(): boolean {
  checked.value = true
  // Once the messages are on screen.
  void nextTick(() => focusFirstInvalid(root.value))
  return Object.keys(missing()).length > 0
}

/** The attributes of a field with a message. */
function invalid(field: Field) {
  if (!errors.value[field]) return {}
  const described = { 'data-invalid': true, 'aria-describedby': `movement-${field}-error` }
  return { ...described, 'aria-invalid': true }
}

/** A picker is also described by its caption, which holds the message mark. */
function described(field: 'category' | 'concept') {
  const error = errors.value[field] ? ` movement-${field}-error` : ''
  return { ...invalid(field), 'aria-describedby': `movement-${field}-caption${error}` }
}

/** A group of choices with a message: it takes the focus itself. */
function invalidGroup(field: Field) {
  if (!errors.value[field]) return {}
  return { 'data-invalid': true, 'aria-describedby': `movement-${field}-error`, tabindex: -1 }
}

const appShell = () => root.value?.closest('.phone-shell') ?? 'body'
/** The new category or concept being made, with the name that was searched. */
const creating = ref<{ kind: 'category' | 'concept'; name: string }>()

const categoryPicks = computed<PickerGroup[]>(() => {
  const option = (id: string, label: string) => {
    const account = categoryAccounts.value.find((item) => item.id === id)
    const name = account?.category?.name ?? label
    return { id, name, label, icon: account?.category?.icon ?? 'more' }
  }
  const grouped = categoryGroupOptions.value.map((entry) => ({
    key: entry.group,
    name: entry.name,
    options: entry.options.map(({ id, label }) => option(id, label)),
  }))
  const rest = uncategorised.value.map((account) => option(account.id, accountLabel(account)))
  return rest.length ? [...grouped, { key: 'rest', options: rest }] : grouped
})
const conceptPicks = computed<PickerGroup[]>(() => [
  {
    key: 'concepts',
    options: incomeAccounts.value.map((account) => {
      const label = incomeLabel(account)
      const icon = account.concept?.icon ?? 'wallet'
      const tone = categoryLook(icon).tone === 'logo' ? 'logo' : 'doc'
      return { id: account.id, name: label, label, icon, tone }
    }),
  },
])

function chooseCreated(accounts: Account[], values: { name: string; group?: CategoryGroup }) {
  reread.value = accounts
  if (creating.value?.kind === 'concept') {
    const found = incomeAccounts.value.find((account) => account.concept?.name === values.name)
    if (found) incomeAccountId.value = found.id
  } else {
    const found = categoryAccounts.value.find(
      (account) =>
        account.category?.group === values.group && account.category?.name === values.name,
    )
    // One only the other person uses is not offered: the earlier choice must not stand in for it.
    categoryAccountId.value = found?.id ?? ''
  }
  creating.value = undefined
}

/** The values as typed, or undefined while something is missing or invalid. */
function read(): MovementValues | undefined {
  const amountMinor = parseAmountMinor(amount.value)
  const mark = before.mark.value
  if (amountMinor === undefined || !mark || Object.keys(missing()).length) return undefined
  return {
    date: date.value,
    description: description.value.trim(),
    currency: activeCurrency.value,
    ...mark,
    amountMinor,
    ...selection(),
  }
}

// Only what was typed: a date or an account picked alone is quick to pick again.
watch(
  () => !!amount.value || Object.values(typed.value).some((text) => text?.trim()),
  (dirty) => emit('dirty', dirty || !!prefill),
  { immediate: !!prefill },
)

const currencyPicked = ref(false)
function pickCurrency(code: Currency) {
  currencyPicked.value = true
  currency.value = code
}

/** Marks only on the tab the message was for. */
const given = computed(() => (prefill?.kind === (props.kind ?? 'expense') ? prefill : undefined))

/** "From the message" while the field holds what it said; "missing" while it holds nothing. */
function mark(value: string, said: string | undefined, note?: string): Mark | undefined {
  if (!given.value) return undefined
  if (!value) return { need: note ?? t('message.need') }
  return value === said ? { from: t('message.from') } : undefined
}

const marks = computed(() => {
  const found = given.value
  if (!found) return {}
  const amountSaid =
    found.amountMinor === undefined ? undefined : minorToAmountInput(found.amountMinor)
  const accountSaid = found.fundingAccountId ?? found.receivingAccountId
  return {
    amount: mark(amount.value, amountSaid, found.doubtfulAmount ? t('message.amounts') : undefined),
    currency: found.currency || currencyPicked.value ? undefined : { need: t('message.currency') },
    date:
      found.date && date.value === found.date
        ? { from: t(found.date === today.value ? 'message.today' : 'message.from') }
        : undefined,
    category: mark(
      isIncome.value ? incomeAccountId.value : categoryAccountId.value,
      found.categoryAccountId,
      found.doubtfulCategory ? t('message.categories') : undefined,
    ),
    preset: mark(presetMissing.value ? '' : preset.value, found.preset),
    account: mark(isIncome.value ? receivingAccountId.value : fundingAccountId.value, accountSaid),
    recipient: mark(recipientAccountId.value, found.recipientAccountId),
  }
})

const unanswered = computed(() => !before.mark.value)

/** Everything that was typed or picked, to tell whether it changed. */
function snapshot(): string {
  return JSON.stringify([
    amount.value,
    description.value,
    date.value,
    activeCurrency.value,
    answer.value,
    selection(),
  ])
}

defineExpose({ snapshot, read, unanswered, askAgain: before.reset, effect, showErrors })
</script>

<template>
  <div ref="root" class="movement">
    <div
      v-if="offeredCurrencies.length > 1"
      class="segmented"
      role="group"
      :aria-label="t('quickAdd.currency')"
    >
      <button
        v-for="code in offeredCurrencies"
        :key="code"
        type="button"
        :class="{ selected: activeCurrency === code }"
        :aria-pressed="activeCurrency === code"
        @click="pickCurrency(code)"
      >
        {{ code }}
      </button>
    </div>

    <FieldMark :mark="marks.currency" />

    <label class="amount-field">
      <span>{{ t('quickAdd.amount') }}<FieldMark :mark="marks.amount" /></span>
      <span
        :class="['amount-field__value', { long: amount.length > 9, invalid: errors.amount }]"
        data-testid="amount-box"
      >
        <span>{{ activeCurrency === 'USD' ? 'US$' : activeCurrency === 'EUR' ? '€' : 'AR$' }}</span>
        <AmountInput
          v-model="amount"
          :style="{ width: `${Math.max(amount.length, 4) + 0.5}ch` }"
          placeholder="0,00"
          data-testid="quick-add-amount"
          required
          v-bind="invalid('amount')"
        />
      </span>
    </label>
    <FieldError id="movement-amount-error" class="centred" :message="errors.amount" />

    <div class="field">
      <label>
        <span>{{ t('quickAdd.description') }}</span>
        <input
          v-model="description"
          data-testid="quick-add-description"
          autocomplete="off"
          required
          v-bind="invalid('description')"
        />
      </label>
      <FieldError id="movement-description-error" :message="errors.description" />
    </div>

    <div class="field-row">
      <div class="field">
        <label>
          <span>{{ t('quickAdd.date') }}<FieldMark :mark="marks.date" /></span>
          <input
            v-model="date"
            data-testid="quick-add-date"
            type="date"
            :max="today"
            required
            v-bind="invalid('date')"
            @focus="refreshToday"
          />
        </label>
        <FieldError id="movement-date-error" :message="errors.date" />
      </div>
      <div v-if="!isPoolTransfer && !isIncome" class="field">
        <span id="movement-category-caption"
          >{{ t('quickAdd.category') }}<FieldMark :mark="marks.category"
        /></span>
        <CategoryPicker
          testid="quick-add-category"
          :title="t('quickAdd.category')"
          :groups="categoryPicks"
          :value="categoryAccountId"
          :creatable="activeCurrency !== 'EUR'"
          :new-label="t('quickAdd.newCategory')"
          v-bind="described('category')"
          @choose="categoryAccountId = $event"
          @create="creating = { kind: 'category', name: $event }"
        />
        <FieldError id="movement-category-error" :message="errors.category" />
      </div>
      <div v-if="isIncome" class="field">
        <span id="movement-concept-caption"
          >{{ t('quickAdd.concept') }}<FieldMark :mark="marks.category"
        /></span>
        <CategoryPicker
          testid="quick-add-concept"
          :title="t('quickAdd.concept')"
          :groups="conceptPicks"
          :value="incomeAccountId"
          creatable
          :new-label="t('quickAdd.newConcept')"
          v-bind="described('concept')"
          @choose="incomeAccountId = $event"
          @create="creating = { kind: 'concept', name: $event }"
        />
        <FieldError id="movement-concept-error" :message="errors.concept" />
      </div>
    </div>

    <BeforeOpeningQuestion
      v-if="openingDate"
      v-model="answer"
      :opening-date="openingDate"
      :date="date"
      :missing="!!errors.before"
    />

    <template v-if="isIncome">
      <AccountTiles
        v-model="receivingAccountId"
        name="quick-add-receiving"
        v-bind="invalidGroup('receiving')"
        :legend="t(isForeign ? 'quickAdd.receivingDollars' : 'quickAdd.receiving')"
        :options="tiles(fundingAccounts)"
        chips
        :mark="marks.account"
      />
      <FieldError id="movement-receiving-error" :message="errors.receiving" />
      <p class="note">{{ t('quickAdd.incomeSplit') }}</p>
    </template>

    <fieldset v-if="!isIncome" class="presets" v-bind="invalidGroup('preset')">
      <legend>{{ t('quickAdd.forWhom') }}<FieldMark :mark="marks.preset" /></legend>
      <div class="preset-grid">
        <button
          v-for="option in presets"
          :key="option"
          type="button"
          :data-testid="`preset-${option}`"
          :class="{ selected: !presetMissing && preset === option }"
          :aria-pressed="!presetMissing && preset === option"
          @click="choosePreset(option)"
        >
          <PersonChoice
            v-if="presetPeople(option)"
            :people="presetPeople(option)!"
            :name="presetLabel(option)"
          >
            {{ presetDetail(option) }}
          </PersonChoice>
          <template v-else>
            <i18n-t
              v-if="namedPreset(option)"
              :keypath="namedPreset(option)!.key"
              tag="strong"
              scope="global"
            >
              <template #name>
                <PersonInitials
                  :people="[namedPreset(option)!.person]"
                  :label="PERSON_NAMES[namedPreset(option)!.person]"
                />
              </template>
            </i18n-t>
            <strong v-else>{{ presetLabel(option) }}</strong>
            <small>{{ presetDetail(option) }}</small>
          </template>
        </button>
      </div>
    </fieldset>
    <FieldError v-if="!isIncome" id="movement-preset-error" :message="errors.preset" />

    <AccountTiles
      v-if="!isPoolTransfer && !isIncome"
      :model-value="fundingAccountId"
      name="quick-add-funding"
      v-bind="invalidGroup('funding')"
      :legend="t(activeCurrency === 'USD' ? 'quickAdd.fundingDollars' : 'quickAdd.funding')"
      :options="tiles(fundingAccounts)"
      chips
      :mark="marks.account"
      @update:model-value="fundingAccountId = $event"
    />
    <FieldError
      v-if="!isPoolTransfer && !isIncome"
      id="movement-funding-error"
      :message="errors.funding"
    />
    <template v-if="isPoolTransfer">
      <AccountTiles
        v-if="kind !== 'draw' || poolAccounts.length > 1"
        v-model="poolAccountId"
        name="quick-add-pool"
        v-bind="invalidGroup('pool')"
        :legend="t('quickAdd.poolAccount')"
        :options="tiles(poolAccounts)"
        chips
      />
      <FieldError id="movement-pool-error" :message="errors.pool" />
      <AccountTiles
        v-model="recipientAccountId"
        name="quick-add-recipient"
        v-bind="invalidGroup('recipient')"
        :legend="t(kind === 'draw' ? 'quickAdd.drawAccount' : 'quickAdd.recipientAccount')"
        :options="tiles(recipientAccounts)"
        chips
        :mark="marks.recipient?.from ? marks.recipient : undefined"
      />
      <FieldError id="movement-recipient-error" :message="errors.recipient" />
      <p v-if="kind === 'draw'" class="note">{{ t('quickAdd.drawSource') }}</p>
    </template>

    <template v-if="showTurn">
      <TurnSelect
        v-model="turn"
        testid="quick-add-turn"
        :hint="turnHint"
        :field="invalid('turn')"
      />
      <FieldError id="movement-turn-error" :message="errors.turn" />
      <p v-if="turnFailed && !pickedTurn" class="hint">{{ t('turn.loadError') }}</p>
    </template>

    <p v-if="needsAccount" class="hint">{{ t('history.archivedHint') }}</p>
    <IouEffect v-if="effect && !effectOutside" icon="scale" data-testid="quick-add-effect">
      {{ effect }}
    </IouEffect>
    <!-- Outside this form's own form: they cannot be nested. -->
    <Teleport v-if="creating" :to="appShell()">
      <NewCategorySheet
        :income="creating.kind === 'concept'"
        :initial-name="creating.name"
        @close="creating = undefined"
        @created="chooseCreated"
      />
    </Teleport>
  </div>
</template>

<style scoped>
.movement {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.segmented,
.field-row {
  display: flex;
  gap: 8px;
}

.segmented {
  align-self: center;
  width: 200px;
  gap: 0;
  padding: 3px;
  border-radius: var(--radius-control);
  background: var(--neutral-soft);
}

button,
input,
select {
  font: inherit;
}

button {
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--card);
  color: var(--text);
  cursor: pointer;
}

.segmented button {
  flex: 1;
  border: 0;
  border-radius: var(--radius-control);
  background: transparent;
  padding: 7px 0;
  color: var(--muted);
  font-size: var(--font-m);
  font-weight: 600;
}

.segmented button.selected {
  background: var(--card);
  color: var(--text);
  box-shadow: var(--shadow);
}

.amount-field {
  display: flex;
  flex-direction: column;
  gap: 2px;
  color: var(--muted);
  font-size: var(--font-m);
  text-align: center;
}

.amount-field__value {
  display: flex;
  align-items: baseline;
  justify-content: center;
  gap: 6px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--card);
  padding: 6px 12px;
  color: var(--text);
  font-size: 44px;
  font-weight: 700;
  letter-spacing: -0.03em;
  line-height: 1.2;
  cursor: text;
}

/* So that a long amount is seen whole; the box keeps its height. */
.amount-field__value.long {
  min-height: 67px;
  align-items: center;
  font-size: var(--font-figure);
}

.amount-field__value:focus-within {
  border-color: var(--brand);
  box-shadow: 0 0 0 3px var(--brand-soft);
}

.amount-field__value.invalid {
  border-color: var(--bad);
}

.amount-field input {
  min-width: 0;
  max-width: 100%;
  border: 0;
  border-radius: var(--radius-control);
  background: transparent;
  padding: 0;
  color: inherit;
  font-size: inherit;
  font-weight: inherit;
  /* Its box shows the focus. */
  outline: none;
}

.centred {
  align-self: center;
}

.field label {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  color: var(--muted);
  font-size: var(--font-m);
  font-weight: 600;
}

.field input,
.field select {
  width: 100%;
  min-height: 46px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--card);
  padding: 10px 12px;
  color: var(--text);
  font-size: var(--font-l);
}

fieldset.presets {
  margin: 0;
  padding: 0;
  border: 0;
}

.presets legend {
  margin-bottom: 6px;
  padding: 0;
  color: var(--muted);
  font-size: var(--font-m);
  font-weight: 600;
}

.preset-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.preset-grid button {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
  padding: 10px 11px;
  text-align: left;
  font-size: var(--font-m);
}

.preset-grid button.selected {
  border-color: var(--brand);
  background: var(--brand-soft);
  box-shadow: inset 0 0 0 1px var(--brand);
}

.preset-grid small {
  color: var(--muted);
  font-size: var(--font-s);
}

.note {
  margin: 0;
  color: var(--muted);
  font-size: var(--font-m);
}

.hint {
  margin: 0;
  border-radius: var(--radius-control);
  background: var(--warn-soft);
  padding: 10px 12px;
  color: var(--warn-text);
  font-size: var(--font-l);
}
</style>
