<script setup lang="ts">
import {
  currentOpeningFigures,
  isOwnCommonAccount,
  type Currency,
  type OpeningFigures,
  type Person,
} from '@finance-wolf/shared'
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import BottomSheet from '../../components/BottomSheet.vue'
import IouEffect from '../../components/IouEffect.vue'
import AmountInput from '../../components/AmountInput.vue'
import { useEurInUse } from '../../composables/useEurInUse'
import { useViewer } from '../../composables/useViewer'
import { useLoad } from '../../composables/useLoad'
import { accountMessage } from '../../lib/accounts'
import {
  fetchAccounts,
  fetchTransactions,
  postTransaction,
  replaceTransaction,
  RequestError,
  type Account,
} from '../../lib/api'
import { fullDate, previousDay, todayInBuenosAires } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import { toLedgerAccounts } from '../../lib/iouEffect'
import { createRetryId } from '../../lib/retryId'
import {
  buildOpeningRequest,
  currencies,
  fillForm,
  isBelowZero,
  openingAccounts,
  readOpening,
  sameFigures,
  type OpeningForm,
  type OpeningFormError,
  type OpeningValues,
} from './opening'

const refusals: Record<string, string> = {
  opening_exists: 'opening.exists',
  entries_before_cutoff: 'opening.entriesBefore',
  marked_after_cutoff: 'opening.markedAfter',
  opening_needs_carlos: 'opening.needsCarlos',
  conflict: 'opening.stale',
}

const { t } = useI18n()
const { me, otherName } = useViewer()
const today = todayInBuenosAires()
const eurInUse = useEurInUse()
const accounts = ref<Account[]>([])
/** What the live opening states today; undefined while none is loaded. */
const live = ref<OpeningFigures>()
const debtCurrencies = computed(() =>
  currencies.filter((currency) => currency !== 'EUR' || eurInUse.value || live.value?.iou.EUR),
)
const notice = ref<'loaded' | 'corrected' | null>(null)
const loaded = ref(false)
const form = reactive<OpeningForm>({
  date: previousDay(today),
  balances: {},
  iou: {
    ARS: { owes: 'daniela', amount: '' },
    USD: { owes: 'daniela', amount: '' },
    EUR: { owes: 'daniela', amount: '' },
  },
})
const formError = ref<OpeningFormError | null>(null)
const review = ref<OpeningValues | null>(null)
const submitting = ref(false)
/** The review closed by itself because the opening changed: the form has to say why. */
const changedElsewhere = ref(false)
const saveError = ref<string | null>(null)
const reviewButton = ref<HTMLButtonElement | null>(null)
const retry = createRetryId()
const reversalRetry = createRetryId()

const fieldsFor = (figures: OpeningFigures | undefined, listed: readonly Account[]) =>
  openingAccounts(listed, {
    stated: new Set(figures?.balances.map(({ accountId }) => accountId)),
    // Only a correction hides them: the server keeps their figures.
    hidePrivate: figures !== undefined && me.value === 'D',
  })
const fields = computed(() => fieldsFor(live.value, accounts.value))

/** Takes over a new reading of the live opening. */
function adopt(figures: OpeningFigures | undefined) {
  if (figures) {
    const ids = fieldsFor(figures, accounts.value).map(({ id }) => id)
    fillForm(form, figures, ids, live.value)
  }
  live.value = figures
}

const { loading, loadFailed, load } = useLoad(async (isCurrent) => {
  const [listed, transactions] = await Promise.all([fetchAccounts(), fetchTransactions()])
  if (!isCurrent()) return
  accounts.value = listed
  adopt(currentOpeningFigures(transactions, toLedgerAccounts(listed)))
  loaded.value = true
})

const groups = computed(() => {
  const owners = me.value === 'C' ? (['C', 'P', 'D'] as const) : (['D', 'C', 'P'] as const)
  return owners
    .map((owner) => ({
      owner,
      accounts: fields.value.filter((account) => account.owner === owner),
    }))
    .filter((group) => group.accounts.length)
})

function label(account: Account): string {
  const message = accountMessage('opening', account.code, me.value)
  if (!message) return account.code
  if (account.code === 'P:BancoNacion:ARS') return t('opening.commonPesos')
  // "USD de …" already names the currency.
  return isOwnCommonAccount(account) ? t(message) : `${t(message)} · ${account.currency}`
}

/** Where someone's own dollars really are, as the viewer should read it. */
function detail(account: Account): string | undefined {
  if (!isOwnCommonAccount(account)) return undefined
  if (account.owner === 'D') return t('opening.dollarsDetail.D')
  return t(`opening.dollarsDetail.${me.value === 'D' ? 'inMine' : 'C'}`)
}

function headingLabel(owner: Person | 'P'): string {
  if (owner === 'P') return t('opening.poolHeading')
  if (owner === me.value) return t('opening.carlosHeading')
  const key = owner === 'D' ? 'opening.dollarsHeading' : 'opening.otherHeading'
  return t(key, { name: otherName.value })
}

const reviewRows = computed(() =>
  groups.value
    .flatMap((group) => group.accounts)
    .flatMap((account) => {
      const balance = review.value?.balances.find(({ accountId }) => accountId === account.id)
      if (!balance) return []
      const amount = formatMoney(balance.amountMinor, account.currency)
      return [{ id: account.id, label: label(account), amount }]
    }),
)
const reviewDebts = computed(() => {
  const debt = (currency: Currency) => {
    const minor = review.value?.iou[currency]
    if (!minor) return []
    return [
      t(`opening.${minor > 0 === (me.value === 'C') ? 'owesMe' : 'iOwe'}`, {
        name: otherName.value,
        amount: formatMoney(Math.abs(minor), currency),
      }),
    ]
  }
  const debts = currencies.flatMap(debt)
  return debts.length ? debts : [t('opening.noDebt')]
})

const debtorLabel = (debtor: Person) =>
  t(`opening.owes.${debtor === me.value ? 'iOwe' : 'theyOwe'}`, { name: otherName.value })

/** Only what has a field: an account that stopped being offered is not sent. */
function readForm() {
  const balances = Object.fromEntries(fields.value.map(({ id }) => [id, form.balances[id] ?? '']))
  return readOpening({ ...form, balances }, today)
}

function openReview() {
  changedElsewhere.value = false
  const read = readForm()
  formError.value = 'error' in read ? read.error : null
  if ('error' in read) return
  saveError.value = null
  review.value = read.values
}

function closeReview() {
  // The outcome belongs to the open sheet, so it stays until the request ends.
  if (submitting.value) return
  review.value = null
  reviewButton.value?.focus()
  // A failed answer does not mean a failed write: show what the server has.
  if (saveError.value) void load()
}

async function saved(kind: 'loaded' | 'corrected') {
  retry.reset()
  reversalRetry.reset()
  review.value = null
  await load()
  notice.value = kind
}

/** Replaces the live opening, unless what it states changed since the form was filled. */
async function correct(values: OpeningValues, shown: OpeningFigures) {
  const key = JSON.stringify([shown.id, values])
  const id = retry.idFor(key)
  const latest = currentOpeningFigures(await fetchTransactions(), toLedgerAccounts(accounts.value))
  // The answer to an earlier try was lost, but it was written.
  if (latest?.id === id) return saved('corrected')
  const ids = fields.value.map((account) => account.id)
  if (!latest || !sameFigures(shown, latest, ids)) {
    adopt(latest)
    const read = readForm()
    review.value = 'error' in read || !latest ? null : read.values
    changedElsewhere.value = review.value === null
    formError.value = 'error' in read ? read.error : null
    saveError.value = 'opening.stale'
    return
  }
  await replaceTransaction(shown.id, {
    reversalId: reversalRetry.idFor(key),
    transaction: buildOpeningRequest(values, {
      id,
      description: t('opening.description'),
      accounts: accounts.value,
    }),
  })
  await saved('corrected')
}

async function confirm() {
  const values = review.value
  if (!values || submitting.value) return
  submitting.value = true
  saveError.value = null
  notice.value = null
  try {
    if (live.value) await correct(values, live.value)
    else {
      await postTransaction(
        buildOpeningRequest(values, {
          id: retry.idFor(JSON.stringify(values)),
          description: t('opening.description'),
          accounts: accounts.value,
        }),
      )
      await saved('loaded')
    }
  } catch (error) {
    const code = error instanceof RequestError ? error.code : undefined
    saveError.value = refusals[code ?? ''] ?? 'opening.saveError'
  } finally {
    submitting.value = false
  }
}

onMounted(load)
</script>

<template>
  <section class="opening" :aria-busy="loading">
    <div v-if="loadFailed" class="message error">
      <span>{{ t('opening.loadError') }}</span>
      <button type="button" @click="load">{{ t('opening.retry') }}</button>
    </div>
    <template v-else-if="loaded">
      <form novalidate @submit.prevent="openReview">
        <p v-if="notice" class="message done" role="status">
          {{
            notice === 'corrected'
              ? t('opening.corrected')
              : t('opening.loaded', { date: fullDate(live?.date ?? form.date) })
          }}
        </p>
        <p v-if="live" class="message done" data-testid="opening-live">
          {{ t('opening.replaces', { date: fullDate(live.date) }) }}
        </p>
        <p class="hint">{{ t('opening.intro') }}</p>
        <label class="field">
          <span>{{ t('opening.date') }}</span>
          <input v-model="form.date" type="date" data-testid="opening-date" :max="today" />
        </label>

        <fieldset v-for="group in groups" :key="group.owner" class="card">
          <legend>{{ headingLabel(group.owner) }}</legend>
          <template v-for="account in group.accounts" :key="account.id">
            <label class="row">
              <span>
                {{ label(account) }}
                <span v-if="detail(account)" class="detail">{{ detail(account) }}</span>
              </span>
              <AmountInput
                v-model="form.balances[account.id]"
                :data-testid="`opening-balance-${account.id}`"
                :class="{ below: isBelowZero(form.balances[account.id]) }"
                :aria-invalid="isBelowZero(form.balances[account.id])"
                :placeholder="account.owner === 'D' ? t('opening.notLoaded') : '0,00'"
              />
            </label>
            <p v-if="isBelowZero(form.balances[account.id])" class="message warn">
              {{ t('opening.belowZero') }}
            </p>
          </template>
        </fieldset>

        <fieldset class="card">
          <legend>{{ t('opening.debtHeading') }}</legend>
          <div v-for="currency in debtCurrencies" :key="currency" class="row">
            <select
              v-model="form.iou[currency].owes"
              :data-testid="`opening-owes-${currency}`"
              :aria-label="t('opening.owesLabel', { currency })"
            >
              <option value="daniela">{{ debtorLabel('D') }}</option>
              <option value="carlos">{{ debtorLabel('C') }}</option>
            </select>
            <span class="currency" aria-hidden="true">{{ currency }}</span>
            <AmountInput
              v-model="form.iou[currency].amount"
              :data-testid="`opening-iou-${currency}`"
              :aria-label="t('opening.debtLabel', { currency })"
              placeholder="0,00"
            />
          </div>
        </fieldset>

        <p v-if="changedElsewhere" class="message error" role="alert">{{ t('opening.stale') }}</p>
        <p v-if="formError" class="message error" role="alert">
          {{ t(`opening.error.${formError}`) }}
        </p>
        <button ref="reviewButton" class="primary" data-testid="opening-review">
          {{ t(live ? 'opening.reviewChanges' : 'opening.review') }}
        </button>
      </form>
    </template>

    <BottomSheet
      v-if="review"
      labelledby="opening-review-title"
      @close="closeReview"
      @submit="confirm"
    >
      <div class="heading">
        <h3 id="opening-review-title">{{ t('opening.reviewTitle') }}</h3>
        <button type="button" class="close" :aria-label="t('opening.close')" @click="closeReview">
          <AppIcon name="close" />
        </button>
      </div>
      <p class="hint">
        {{ t('opening.asOf', { date: fullDate(review.date) }) }}
        <template v-if="live">{{ t('opening.replacesPrevious') }}</template>
      </p>
      <ul v-if="reviewRows.length">
        <li v-for="row in reviewRows" :key="row.id">
          <span>{{ row.label }}</span>
          <strong>{{ row.amount }}</strong>
        </li>
      </ul>
      <IouEffect>
        <span>
          <span v-for="debt in reviewDebts" :key="debt" class="debt">{{ debt }}</span>
        </span>
      </IouEffect>
      <p v-if="saveError" class="message error" role="alert">{{ t(saveError) }}</p>
      <button class="primary" data-testid="opening-confirm" :disabled="submitting">
        {{
          submitting ? t('opening.saving') : t(live ? 'opening.saveCorrection' : 'opening.confirm')
        }}
      </button>
    </BottomSheet>
  </section>
</template>

<style scoped>
.opening {
  width: min(100%, 560px);
  margin: 0 auto;
  color: var(--text);
}

form {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

p,
h3 {
  margin: 0;
}

h3 {
  font-size: var(--font-xl);
}

.hint {
  color: var(--muted);
  font-size: var(--font-m);
}

.card {
  margin: 0;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--card);
  padding: 12px 14px;
  box-shadow: var(--shadow);
}

legend {
  float: left;
  width: 100%;
  margin-bottom: 8px;
  padding: 0;
  color: var(--muted);
  font-size: var(--font-s);
  font-weight: 650;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  color: var(--muted);
  font-size: var(--font-m);
  font-weight: 600;
}

.row {
  display: flex;
  clear: both;
  align-items: center;
  gap: 8px;
  padding: 4px 0;
  font-size: var(--font-l);
  font-weight: 600;
}

.row > span:first-child {
  flex: 1;
  min-width: 0;
}

input,
select {
  min-height: 44px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--card);
  padding: 9px 13px;
  color: var(--text);
  font: inherit;
  font-size: var(--font-l);
}

.detail {
  display: block;
  color: var(--muted);
  font-size: var(--font-s);
  font-weight: 500;
}

.row input {
  width: 140px;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

select {
  flex: 1;
  min-width: 0;
}

.currency {
  color: var(--muted);
  font-size: var(--font-m);
}

button {
  min-height: 44px;
  border: 1px solid var(--line);
  border-radius: var(--radius-panel);
  background: var(--card);
  padding: 10px 14px;
  color: var(--text);
  font: inherit;
  font-weight: 650;
  cursor: pointer;
}

button.primary {
  border-color: var(--brand);
  background: var(--brand);
  color: var(--on-fill);
  font-weight: 700;
}

button:disabled {
  cursor: wait;
  opacity: 0.7;
}

.heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

button.close {
  display: grid;
  min-width: 44px;
  place-items: center;
  border: 0;
  color: var(--muted);
}

ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  padding: 7px 0;
  font-size: var(--font-l);
  font-variant-numeric: tabular-nums;
}

li + li {
  border-top: 1px solid var(--line);
}

.debt {
  display: block;
}

.message {
  border-radius: var(--radius-control);
  padding: 10px 12px;
  font-size: var(--font-l);
}

.done {
  background: var(--brand-soft);
  color: var(--brand);
}

.warn {
  background: var(--warn-soft);
  color: var(--warn-text);
}

.row input.below {
  border-color: var(--bad-text);
}

.error {
  background: var(--bad-soft);
  color: var(--bad-text);
}

div.error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
</style>
