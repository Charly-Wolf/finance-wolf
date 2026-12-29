<script setup lang="ts">
import type { Currency, ListedTransaction, Person } from '@finance-wolf/shared'
import { computed, onMounted, reactive, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import BottomSheet from '../../components/BottomSheet.vue'
import IouEffect from '../../components/IouEffect.vue'
import type { Screen } from '../../components/screen'
import { useEurInUse } from '../../composables/useEurInUse'
import { useViewer } from '../../composables/useViewer'
import { useLoad } from '../../composables/useLoad'
import { accountMessage } from '../../lib/accounts'
import {
  fetchAccounts,
  fetchTransactions,
  postTransaction,
  RequestError,
  type Account,
} from '../../lib/api'
import { monthLabel, previousDay, shortDate, todayInBuenosAires } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import { createRetryId } from '../../lib/retryId'
import {
  buildOpeningRequest,
  currencies,
  findLiveOpening,
  openingAccounts,
  readOpening,
  type OpeningForm,
  type OpeningFormError,
  type OpeningValues,
} from './opening'

const refusals: Record<string, string> = {
  opening_exists: 'opening.exists',
  entries_before_cutoff: 'opening.entriesBefore',
}

const emit = defineEmits<{ open: [screen: Screen] }>()
const { t } = useI18n()
const { me, otherName } = useViewer()
const today = todayInBuenosAires()
const eurInUse = useEurInUse()
const debtCurrencies = computed(() =>
  currencies.filter((currency) => currency !== 'EUR' || eurInUse.value),
)
const accounts = ref<Account[]>([])
const live = ref<ListedTransaction>()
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
const saveError = ref<string | null>(null)
const reviewButton = ref<HTMLButtonElement | null>(null)
const retry = createRetryId()

const { loading, loadFailed, load } = useLoad(async (isCurrent) => {
  const [listed, transactions] = await Promise.all([fetchAccounts(), fetchTransactions()])
  if (!isCurrent()) return
  accounts.value = listed
  live.value = findLiveOpening(transactions)
  loaded.value = true
})

const groups = computed(() => {
  const fields = openingAccounts(accounts.value)
  return (
    [
      ['carlosHeading', 'C'],
      ['poolHeading', 'P'],
    ] as const
  ).map(([heading, owner]) => ({
    heading,
    accounts: fields.filter((account) => account.owner === owner),
  }))
})

function label(account: Account): string {
  const message = accountMessage('opening', account.code, me.value)
  return message ? `${t(message)} · ${account.currency}` : account.code
}

const headingLabel = (heading: 'carlosHeading' | 'poolHeading') =>
  heading === 'carlosHeading' && me.value === 'D'
    ? t('opening.otherHeading', { name: otherName.value })
    : t(`opening.${heading}`)

const fullDate = (date: string) => `${shortDate(date)} ${date.slice(0, 4)}`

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

function openReview() {
  const read = readOpening(form, today)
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

async function confirm() {
  const values = review.value
  if (!values || submitting.value) return
  submitting.value = true
  saveError.value = null
  try {
    await postTransaction(
      buildOpeningRequest(values, {
        id: retry.idFor(JSON.stringify(values)),
        description: t('opening.description'),
        accounts: accounts.value,
      }),
    )
    retry.reset()
    review.value = null
    await load()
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
      <article v-if="live" class="card" data-testid="opening-live">
        <p role="status">
          <strong>{{ t('opening.loaded', { date: fullDate(live.date) }) }}</strong>
        </p>
        <p class="hint">
          {{ t('opening.correct', { month: monthLabel(live.date.slice(0, 7)) }) }}
        </p>
        <button type="button" data-testid="opening-history" @click="emit('open', 'history')">
          {{ t('opening.goToHistory') }}
        </button>
      </article>

      <form v-else novalidate @submit.prevent="openReview">
        <p class="hint">{{ t('opening.intro') }}</p>
        <label class="field">
          <span>{{ t('opening.date') }}</span>
          <input v-model="form.date" type="date" data-testid="opening-date" :max="today" />
        </label>

        <fieldset v-for="group in groups" :key="group.heading" class="card">
          <legend>{{ headingLabel(group.heading) }}</legend>
          <label v-for="account in group.accounts" :key="account.id" class="row">
            <span>{{ label(account) }}</span>
            <input
              v-model="form.balances[account.id]"
              :data-testid="`opening-balance-${account.id}`"
              inputmode="decimal"
              placeholder="0,00"
              autocomplete="off"
            />
          </label>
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
            <input
              v-model="form.iou[currency].amount"
              :data-testid="`opening-iou-${currency}`"
              :aria-label="t('opening.debtLabel', { currency })"
              inputmode="decimal"
              placeholder="0,00"
              autocomplete="off"
            />
          </div>
        </fieldset>

        <p v-if="formError" class="message error" role="alert">
          {{ t(`opening.error.${formError}`) }}
        </p>
        <button ref="reviewButton" class="primary" data-testid="opening-review">
          {{ t('opening.review') }}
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
      <p class="hint">{{ t('opening.asOf', { date: fullDate(review.date) }) }}</p>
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
        {{ submitting ? t('opening.saving') : t('opening.confirm') }}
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

form,
article {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

p,
h3 {
  margin: 0;
}

h3 {
  font-size: 17px;
}

.hint {
  color: var(--muted);
  font-size: 13px;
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
  font-size: 12px;
  font-weight: 650;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  color: var(--muted);
  font-size: 12.5px;
  font-weight: 600;
}

.row {
  display: flex;
  clear: both;
  align-items: center;
  gap: 8px;
  padding: 4px 0;
  font-size: 14px;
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
  border-radius: 12px;
  background: var(--card);
  padding: 9px 13px;
  color: var(--text);
  font: inherit;
  font-size: 15px;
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
  font-size: 12.5px;
}

button {
  min-height: 44px;
  border: 1px solid var(--line);
  border-radius: 14px;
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
  color: #fff;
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
  font-size: 14px;
  font-variant-numeric: tabular-nums;
}

li + li {
  border-top: 1px solid var(--line);
}

.debt {
  display: block;
}

.message {
  border-radius: 12px;
  padding: 10px 12px;
  font-size: 14px;
}

.error {
  background: var(--bad-soft);
  color: #a31d26;
}

div.error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}
</style>
