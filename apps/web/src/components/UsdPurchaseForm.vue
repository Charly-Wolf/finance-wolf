<script setup lang="ts">
import { useToday } from '../composables/useToday'
import {
  PERSON_NAMES,
  deriveFxRate,
  splitPoolAmount,
  type IouDeltas,
  type LiveOpening,
  type Person,
} from '@finance-wolf/shared'
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { focusFirstInvalid } from '../lib/focusFirstInvalid'
import BeforeOpeningQuestion from './BeforeOpeningQuestion.vue'
import IouEffect from './IouEffect.vue'
import AmountInput from './AmountInput.vue'
import FieldError from './FieldError.vue'
import FieldMark, { type Mark } from './FieldMark.vue'
import { useBeforeOpening } from '../composables/useBeforeOpening'
import { useViewer } from '../composables/useViewer'
import type { Account } from '../lib/api'
import { debtPhrase } from '../lib/debtWording'
import { presetIouDelta } from '../lib/iouEffect'
import { formatMoney, formatRate, minorToAmountInput, parseAmountMinor } from '../lib/money'
import type { Prefill } from '../lib/prefill'
import {
  buildUsdPurchase,
  usdPurchaseCodes,
  type UsdOwner,
  type UsdPurchaseValues,
} from '../lib/quickAdd'

// `initial` is read once: mount the form again to correct another purchase.
const props = defineProps<{
  accounts: Account[]
  /** The purchase being corrected. */
  initial?: UsdPurchaseValues | undefined
  /** Fields a message filled, read once like `initial`. */
  prefill?: Prefill | undefined
  opening?: LiveOpening | null | undefined
  debt?: IouDeltas | undefined
  /** The parent shows the debt line, from `effect`. */
  effectOutside?: boolean
}>()
const emit = defineEmits<{ dirty: [value: boolean] }>()
const { t } = useI18n()
const { me } = useViewer()
/** Whose the dollars are when all the pesos bought them. */
type WholeOwner = Exclude<UsdOwner, 'split'>
const owners = computed<WholeOwner[]>(() => [
  ...(me.value === 'C' ? (['carlos', 'daniela'] as const) : (['daniela', 'carlos'] as const)),
  'half',
])

/** What each one gets once it is typed, in the order of the title; how it is done until then. */
const splitDetail = computed(() => {
  const usdMinor = parseAmountMinor(usd.value)
  if (usdMinor === undefined || !withdrawal.value) return t('quickAdd.usd.uses.splitDetail')
  const { withdrawnMinor, usedMinor } = withdrawal.value
  return t('quickAdd.usd.bothGet', {
    amount: formatMoney(withdrawnMinor - usedMinor, 'ARS'),
    other: formatMoney(usdMinor, 'USD'),
  })
})

/** Each one's dollars once they are typed; the proportion until then. */
function ownerDetail(option: WholeOwner): string {
  const usdMinor = option === 'half' ? parseAmountMinor(usd.value) : undefined
  if (usdMinor === undefined) return t(`quickAdd.usd.ownerDetails.${option}`)
  const { carlosMinor, sisterMinor } = splitPoolAmount(usdMinor)
  const amount = formatMoney(carlosMinor, 'USD')
  if (carlosMinor === sisterMinor) return t('quickAdd.usd.eachGets', { amount })
  return t('quickAdd.usd.bothGet', { amount, other: formatMoney(sisterMinor, 'USD') })
}

function ownerLabel(option: WholeOwner): string {
  if (option === 'half') return t('quickAdd.usd.half')
  return PERSON_NAMES[option === 'carlos' ? 'C' : 'D']
}

const ownerPeople: Record<WholeOwner, Person[]> = {
  carlos: ['C'],
  daniela: ['D'],
  half: ['C', 'D'],
}

const initial = props.initial
const initialSplit = initial?.owner === 'split' ? initial : undefined
const prefill = props.prefill
const asInput = (minor: number | undefined) =>
  minor === undefined ? '' : minorToAmountInput(minor)
const twice = (input: string) => {
  const minor = parseAmountMinor(input)
  return asInput(minor === undefined ? undefined : minor * 2)
}
const ars = ref(asInput(initialSplit ? undefined : (initial?.arsMinor ?? prefill?.arsMinor)))
const usd = ref(asInput(initial?.usdMinor ?? prefill?.usdMinor))
const withdrawn = ref(initialSplit ? minorToAmountInput(initialSplit.withdrawnMinor) : '')
/** Undefined until the pesos used are edited: until then they are half of the withdrawal. */
const typedUsed = ref(
  initialSplit && initialSplit.arsMinor !== splitPoolAmount(initialSplit.withdrawnMinor).carlosMinor
    ? minorToAmountInput(initialSplit.arsMinor)
    : undefined,
)
const used = computed({
  get: () => {
    if (typedUsed.value !== undefined) return typedUsed.value
    const withdrawnMinor = parseAmountMinor(withdrawn.value)
    // Carlos's half, with the odd centavo, so that the debt does not change.
    return withdrawnMinor === undefined
      ? ''
      : minorToAmountInput(splitPoolAmount(withdrawnMinor).carlosMinor)
  },
  set: (value) => {
    // A withdrawal worked out from a message stays at twice the pesos used until it is typed.
    const follows = prefill?.arsMinor !== undefined && prefill.withdrawnMinor === undefined
    if (follows && withdrawn.value === twice(used.value)) withdrawn.value = twice(value)
    typedUsed.value = value
  },
})
/** The two amounts of a withdrawal, or undefined while they leave nothing for Daniela. */
const withdrawal = computed(() => {
  const withdrawnMinor = parseAmountMinor(withdrawn.value)
  const usedMinor = parseAmountMinor(used.value)
  if (withdrawnMinor === undefined || usedMinor === undefined) return undefined
  return usedMinor < withdrawnMinor ? { withdrawnMinor, usedMinor } : undefined
})
const { today, refreshToday } = useToday()
const date = ref(initial?.date ?? prefill?.date ?? today.value)
/** Undefined until the description is touched: from then on it is never replaced. */
const typed = ref(initial?.description)
const description = computed({
  get: () => typed.value ?? suggestedDescription(date.value),
  set: (value) => (typed.value = value),
})

function suggestedDescription(day: string): string {
  if (!day) return ''
  const date = day.split('-').reverse().join('-')
  return t('quickAdd.usd.suggestedDescription', { date })
}
// A split withdrawal is the usual purchase, so a message that names nobody gets it too.
// Undefined: all the pesos bought dollars, and nobody was chosen yet.
const owner = ref<UsdOwner | undefined>(initial?.owner ?? prefill?.owner ?? 'split')
/** Chosen again on going back to "all to dollars". */
const wholeOwner = ref<WholeOwner>()
/**
 * The withdrawal a message said, or twice the pesos it said were paid: Daniela usually buys the
 * dollars with half of what she withdraws.
 */
function useSaidPesos() {
  if (owner.value !== 'split') return
  const { arsMinor, withdrawnMinor } = prefill ?? {}
  withdrawn.value ||= asInput(withdrawnMinor ?? (arsMinor === undefined ? undefined : arsMinor * 2))
  if (arsMinor !== undefined) typedUsed.value ??= asInput(arsMinor)
}
useSaidPesos()
function chooseOwner(option: UsdOwner) {
  if (owner.value && owner.value !== 'split') wholeOwner.value = owner.value
  owner.value = option
  useSaidPesos()
}
function chooseWhole() {
  if (owner.value === 'split') owner.value = wholeOwner.value
}
const before = useBeforeOpening(
  () => date.value,
  () => props.opening,
  initial?.beforeOpening,
)
const { answer, openingDate } = before
const unanswered = computed(() => !before.mark.value)

function accountId(code: string) {
  return props.accounts.find((account) => account.code === code && !account.archived)?.id
}

/** The accounts of the purchase, or undefined while one of them is not there. */
const chosen = computed(() => {
  const poolArsAccountId = accountId(usdPurchaseCodes.poolArsAccountId)
  const carlosUsdAccountId = accountId(usdPurchaseCodes.carlosUsdAccountId)
  const danielaUsdAccountId = accountId(usdPurchaseCodes.danielaUsdAccountId)
  const fxArsAccountId = accountId(usdPurchaseCodes.fxArsAccountId)
  const fxUsdAccountId = accountId(usdPurchaseCodes.fxUsdAccountId)
  const danielaArsAccountId = accountId(usdPurchaseCodes.danielaArsAccountId)
  // Only whoever gets dollars needs an account.
  if (owner.value && owner.value !== 'daniela' && !carlosUsdAccountId) return undefined
  if ((owner.value === 'half' || owner.value === 'daniela') && !danielaUsdAccountId)
    return undefined
  if (owner.value === 'split' && !danielaArsAccountId) return undefined
  if (!poolArsAccountId || !fxArsAccountId || !fxUsdAccountId) return undefined
  return {
    poolArsAccountId,
    carlosUsdAccountId: carlosUsdAccountId ?? '',
    danielaUsdAccountId: danielaUsdAccountId ?? '',
    danielaArsAccountId: danielaArsAccountId ?? '',
    fxArsAccountId,
    fxUsdAccountId,
  }
})
const blocked = computed(() => !chosen.value)

const amounts = computed(() => {
  const arsMinor =
    owner.value === 'split' ? withdrawal.value?.usedMinor : parseAmountMinor(ars.value)
  const usdMinor = parseAmountMinor(usd.value)
  if (arsMinor === undefined || usdMinor === undefined) return undefined
  const fxRate = deriveFxRate(arsMinor, usdMinor)
  return fxRate === undefined ? undefined : { arsMinor, usdMinor, fxRate }
})

const purchase = computed(() => {
  if (!owner.value || !amounts.value || !chosen.value) return undefined
  const { danielaArsAccountId, ...accounts } = chosen.value
  const common = { ...amounts.value, ...accounts }
  if (owner.value !== 'split') return { ...common, owner: owner.value }
  if (!withdrawal.value) return undefined
  const { withdrawnMinor } = withdrawal.value
  return { ...common, owner: owner.value, withdrawnMinor, danielaArsAccountId }
})

/** Who gets how many dollars: the odd centavo is Carlos's. */
function halfLabel(usdMinor: number): string {
  const { carlosMinor, sisterMinor } = splitPoolAmount(usdMinor)
  const amount = formatMoney(carlosMinor, 'USD')
  if (carlosMinor === sisterMinor) return t('quickAdd.usd.halfEach', { amount })
  return t('quickAdd.usd.halfUneven', { amount, other: formatMoney(sisterMinor, 'USD') })
}

const effectLabel = computed(() => {
  if (!purchase.value) return undefined
  // The ID and the description do not change the debt.
  const request = buildUsdPurchase({ ...purchase.value, id: '', date: date.value, description: '' })
  const delta = presetIouDelta(request, props.accounts)
  if (delta === undefined) return undefined
  if (purchase.value.owner === 'half') return halfLabel(purchase.value.usdMinor)
  if (delta === 0) return t('quickAdd.effect.none')
  const before = props.debt?.ARS
  return before === undefined ? undefined : debtPhrase(t, me.value, before, delta, 'ARS')?.text
})

const effect = computed(() => {
  if (answer.value === 'included' && openingDate.value) return t('beforeOpening.noEffect')
  return unanswered.value ? undefined : effectLabel.value
})

/** Saving was tried: from then on each missing field says so, until it is corrected. */
const checked = ref(false)
const root = ref<HTMLElement | null>(null)
type Field = 'owner' | 'usd' | 'ars' | 'withdrawn' | 'used' | 'description' | 'date' | 'before'

function missing(): Partial<Record<Field, string>> {
  const found: Partial<Record<Field, string>> = {}
  const need = (field: Field, ok: unknown, message: string = field) => {
    if (!ok) found[field] = t(`quickAdd.missing.${message}`)
  }
  need('owner', owner.value)
  if (owner.value === 'split') {
    const withdrawnMinor = parseAmountMinor(withdrawn.value)
    const usedMinor = parseAmountMinor(used.value)
    need('withdrawn', withdrawnMinor !== undefined)
    // Half of nothing yet: only the withdrawal is missing.
    need('used', usedMinor !== undefined || typedUsed.value === undefined)
    if (withdrawnMinor !== undefined && usedMinor !== undefined) {
      need('used', usedMinor < withdrawnMinor, 'usedTooMuch')
    }
  } else if (owner.value) need('ars', parseAmountMinor(ars.value) !== undefined)
  // Without an owner the amounts are not on screen yet.
  if (owner.value) need('usd', parseAmountMinor(usd.value) !== undefined)
  need('description', description.value.trim())
  need('date', date.value)
  // Its message is written by the question itself.
  need('before', before.mark.value)
  if (date.value > today.value) need('date', false, 'future')
  return found
}
const errors = computed(() => (checked.value ? missing() : {}))

function showErrors(): boolean {
  checked.value = true
  // Once the messages are on screen.
  void nextTick(() => focusFirstInvalid(root.value))
  return Object.keys(missing()).length > 0
}

function invalid(field: Field) {
  if (!errors.value[field]) return {}
  const described = { 'data-invalid': true, 'aria-describedby': `purchase-${field}-error` }
  return { ...described, 'aria-invalid': true }
}

/** A group of buttons: the focus goes to the group. */
function invalidOwner() {
  if (!errors.value.owner) return {}
  return { 'data-invalid': true, 'aria-describedby': 'purchase-owner-error', tabindex: -1 }
}

/** The values as typed, or undefined while something is missing or invalid. */
function read(): UsdPurchaseValues | undefined {
  const text = description.value.trim()
  const mark = before.mark.value
  if (!purchase.value || !mark || Object.keys(missing()).length) return undefined
  return { date: date.value, description: text, ...mark, ...purchase.value }
}

watch(
  () => !!(ars.value || withdrawn.value || typedUsed.value || usd.value || typed.value?.trim()),
  (dirty) => emit('dirty', dirty || !!prefill),
  { immediate: !!prefill },
)

/** "From the message" while the field holds what it said; "missing" while it holds nothing. */
function mark(value: string, said: string): Mark | undefined {
  if (!prefill) return undefined
  if (!value) return { need: t(prefill.doubtfulAmount ? 'message.amounts' : 'message.need') }
  return value === said ? { from: t('message.from') } : undefined
}

const marks = computed(() => {
  if (!prefill) return {}
  return {
    owner: owner.value && owner.value === prefill.owner ? { from: t('message.from') } : undefined,
    withdrawn: mark(withdrawn.value, asInput(prefill.withdrawnMinor)),
    ars: mark(ars.value, asInput(prefill.arsMinor)),
    usd: mark(usd.value, asInput(prefill.usdMinor)),
    used:
      prefill.arsMinor !== undefined && used.value === asInput(prefill.arsMinor)
        ? { from: t('message.from') }
        : undefined,
    date:
      prefill.date && date.value === prefill.date
        ? { from: t(prefill.date === today.value ? 'message.today' : 'message.from') }
        : undefined,
    rate: prefill.doubtfulRate ? { need: t('message.rate') } : undefined,
  }
})

/** Everything that was typed or picked, to tell whether it changed. */
function snapshot(): string {
  return JSON.stringify([
    owner.value,
    ars.value,
    withdrawn.value,
    used.value,
    usd.value,
    date.value,
    description.value,
    answer.value,
  ])
}

defineExpose({
  snapshot,
  read,
  blocked,
  unanswered,
  askAgain: before.reset,
  effect,
  showErrors,
})
import PersonInitials from './PersonInitials.vue'
import PersonChoice from './PersonChoice.vue'
</script>

<template>
  <div ref="root" class="purchase">
    <fieldset>
      <legend>{{ t('quickAdd.usd.pesosUse') }}</legend>
      <div class="uses">
        <button
          type="button"
          data-testid="usd-owner-split"
          :class="{ selected: owner === 'split' }"
          :aria-pressed="owner === 'split'"
          @click="chooseOwner('split')"
        >
          <i18n-t keypath="quickAdd.usd.uses.split" tag="strong" scope="global">
            <template #daniela>
              <PersonInitials :people="['D']" :label="PERSON_NAMES.D" />
            </template>
            <template #carlos>
              <PersonInitials :people="['C']" :label="PERSON_NAMES.C" />
            </template>
          </i18n-t>
          <small>{{ splitDetail }}</small>
        </button>
        <button
          type="button"
          data-testid="usd-all"
          :class="{ selected: owner !== 'split' }"
          :aria-pressed="owner !== 'split'"
          @click="chooseWhole"
        >
          <strong>{{ t('quickAdd.usd.uses.all') }}</strong>
          <small>{{ t('quickAdd.usd.uses.allDetail') }}</small>
        </button>
      </div>
    </fieldset>

    <fieldset v-if="owner !== 'split'" v-bind="invalidOwner()">
      <legend>{{ t('quickAdd.usd.forWhom') }}<FieldMark :mark="marks.owner" /></legend>
      <div class="owners">
        <button
          v-for="option in owners"
          :key="option"
          type="button"
          :data-testid="`usd-owner-${option}`"
          :class="{ selected: owner === option }"
          :aria-pressed="owner === option"
          @click="chooseOwner(option)"
        >
          <PersonChoice :people="ownerPeople[option]" :name="ownerLabel(option)">
            {{ ownerDetail(option) }}
          </PersonChoice>
        </button>
      </div>
      <FieldError id="purchase-owner-error" :message="errors.owner" />
      <p v-if="!errors.owner" class="note">{{ t('quickAdd.usd.hint') }}</p>
    </fieldset>

    <template v-if="owner === 'split'">
      <div class="field">
        <label>
          <span>{{ t('quickAdd.usd.withdrawn') }}<FieldMark :mark="marks.withdrawn" /></span>
          <AmountInput
            v-model="withdrawn"
            data-testid="usd-withdrawn"
            placeholder="0,00"
            required
            v-bind="invalid('withdrawn')"
          />
        </label>
        <FieldError id="purchase-withdrawn-error" :message="errors.withdrawn" />
      </div>
    </template>
    <div v-else-if="owner" class="field">
      <label>
        <span>{{ t('quickAdd.usd.ars') }}<FieldMark :mark="marks.ars" /></span>
        <AmountInput
          v-model="ars"
          data-testid="usd-ars"
          placeholder="0,00"
          required
          v-bind="invalid('ars')"
        />
      </label>
      <FieldError id="purchase-ars-error" :message="errors.ars" />
    </div>
    <div v-if="owner" class="field">
      <label>
        <span>{{ t('quickAdd.usd.usd') }}<FieldMark :mark="marks.usd" /></span>
        <AmountInput
          v-model="usd"
          data-testid="usd-usd"
          placeholder="0,00"
          required
          v-bind="invalid('usd')"
        />
      </label>
      <FieldError id="purchase-usd-error" :message="errors.usd" />
    </div>
    <p v-if="owner && amounts" class="note" data-testid="usd-rate" aria-live="polite">
      {{ t('quickAdd.usd.rate', { rate: formatRate(amounts.fxRate) }) }}
    </p>
    <FieldMark v-if="owner" :mark="marks.rate" />
    <template v-if="owner === 'split'">
      <div class="field">
        <label>
          <span>{{ t('quickAdd.usd.used') }}<FieldMark :mark="marks.used" /></span>
          <AmountInput
            v-model="used"
            data-testid="usd-used"
            placeholder="0,00"
            required
            v-bind="invalid('used')"
          />
        </label>
        <FieldError id="purchase-used-error" :message="errors.used" />
      </div>
      <p v-if="typedUsed === undefined" class="note">{{ t('quickAdd.usd.usedHint') }}</p>
    </template>

    <div class="field">
      <label>
        <span>{{ t('quickAdd.date') }}<FieldMark :mark="marks.date" /></span>
        <input
          v-model="date"
          data-testid="usd-date"
          type="date"
          :max="today"
          required
          v-bind="invalid('date')"
          @focus="refreshToday"
        />
      </label>
      <FieldError id="purchase-date-error" :message="errors.date" />
    </div>

    <BeforeOpeningQuestion
      v-if="openingDate"
      v-model="answer"
      :opening-date="openingDate"
      :date="date"
      :missing="!!errors.before"
    />
    <div class="field">
      <label>
        <span>{{ t('quickAdd.description') }}</span>
        <input
          v-model="description"
          data-testid="usd-description"
          autocomplete="off"
          required
          v-bind="invalid('description')"
        />
      </label>
      <FieldError id="purchase-description-error" :message="errors.description" />
    </div>

    <p v-if="blocked && accounts.length" class="missing">{{ t('quickAdd.usd.missingAccount') }}</p>
    <IouEffect v-if="effect && !effectOutside" icon="scale" data-testid="usd-effect">
      {{ effect }}
    </IouEffect>
  </div>
</template>

<style scoped>
.purchase {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.field label {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  color: var(--muted);
  font-size: var(--font-m);
  font-weight: 600;
}

.field input {
  width: 100%;
  min-height: 46px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--card);
  padding: 10px 12px;
  color: var(--text);
  font: inherit;
  font-size: var(--font-l);
}

fieldset {
  min-width: 0;
  margin: 0;
  border: 0;
  padding: 0;
}

legend {
  margin-bottom: 6px;
  padding: 0;
  color: var(--muted);
  font-size: var(--font-m);
  font-weight: 600;
}

.uses,
.owners {
  display: grid;
  gap: 8px;
}

.owners {
  grid-template-columns: repeat(3, 1fr);
}

fieldset > .note,
fieldset > .field-error {
  margin-top: 6px;
}

button {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--card);
  padding: 10px 11px;
  color: var(--text);
  font: inherit;
  font-size: var(--font-m);
  text-align: left;
  overflow-wrap: anywhere;
  cursor: pointer;
}

button.selected {
  border-color: var(--brand);
  background: var(--brand-soft);
  box-shadow: inset 0 0 0 1px var(--brand);
}

small {
  color: var(--muted);
  font-size: var(--font-s);
}

.note {
  margin: 0;
  color: var(--muted);
  font-size: var(--font-m);
}

.missing {
  margin: 0;
  border-radius: var(--radius-control);
  background: var(--warn-soft);
  padding: 10px 12px;
  color: var(--warn-text);
  font-size: var(--font-l);
}
</style>
