<script setup lang="ts">
import type { BalancesResponse, Currency } from '@finance-wolf/shared'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { fetchBalances, postTransaction } from './api'
import {
  buildSettlementRequest,
  formatMoneyMinor,
  minorToAmountInput,
  settlementDirection,
} from './balances'
import { parseAmountMinor } from './quick-add'

const { t, locale } = useI18n()
const summary = ref<BalancesResponse | null>(null)
const loadFailed = ref(false)
const loading = ref(true)
const selectedCurrency = ref<Currency | null>(null)
const settlementDate = ref('')
const settlementAmount = ref('')
const carlosAccountId = ref('')
const danielaAccountId = ref('')
const submitting = ref(false)
const saveError = ref(false)
const saved = ref(false)
let retryKey: string | undefined
let retryId: string | undefined

const displayLocale = computed(() => (locale.value === 'es' ? 'es-AR' : 'en-US'))
const selectedIou = computed(
  () =>
    summary.value?.iou.find((balance) => balance.currency === selectedCurrency.value)?.minor ?? 0,
)
const selectedAccounts = computed(
  () =>
    summary.value?.accounts.filter((account) => account.currency === selectedCurrency.value) ?? [],
)
const carlosAccounts = computed(() =>
  selectedAccounts.value.filter((account) => account.owner === 'C'),
)
const danielaAccounts = computed(() =>
  selectedAccounts.value.filter((account) => account.owner === 'D'),
)

function money(minor: number, currency: Currency): string {
  return formatMoneyMinor(minor, currency, displayLocale.value)
}

function iouText(minor: number): string {
  if (minor > 0) return t('balances.danielaOwes')
  if (minor < 0) return t('balances.carlosOwes')
  return t('balances.settled')
}

function accountLabel(code: string): string {
  if (code.startsWith('C:Galicia:')) return t('balances.accounts.galicia')
  if (code.startsWith('C:MercadoPago:')) return t('balances.accounts.mercadoPago')
  if (code.startsWith('C:BancoNacion:')) return t('balances.accounts.bancoNacion')
  if (code.startsWith('P:BancoNacion:')) return t('balances.accounts.shared')
  if (code.startsWith('D:Unreconciled:')) return t('balances.accounts.danielaUnreconciled')
  if (code.startsWith('C:Unreconciled:')) return t('balances.accounts.carlosUnreconciled')
  return code
}

async function load() {
  loading.value = true
  loadFailed.value = false
  try {
    summary.value = await fetchBalances()
  } catch {
    loadFailed.value = true
  } finally {
    loading.value = false
  }
}

function openSettlement(currency: Currency) {
  if (!summary.value) return
  const iou = summary.value.iou.find((balance) => balance.currency === currency)
  if (!iou || iou.minor === 0) return

  selectedCurrency.value = currency
  settlementAmount.value = minorToAmountInput(Math.abs(iou.minor))
  carlosAccountId.value = ''
  danielaAccountId.value = ''
  const accounts = summary.value.accounts.filter((account) => account.currency === currency)
  carlosAccountId.value = accounts.find((account) => account.owner === 'C')?.id ?? ''
  danielaAccountId.value = accounts.find((account) => account.owner === 'D')?.id ?? ''
  saveError.value = false
  saved.value = false
}

function closeSettlement() {
  selectedCurrency.value = null
  retryKey = undefined
  retryId = undefined
}

async function submitSettlement() {
  const amountMinor = parseAmountMinor(settlementAmount.value)
  if (
    !selectedCurrency.value ||
    !amountMinor ||
    !settlementDate.value ||
    !carlosAccountId.value ||
    !danielaAccountId.value ||
    amountMinor > Math.abs(selectedIou.value)
  ) {
    saveError.value = true
    return
  }

  saveError.value = false
  submitting.value = true
  try {
    const requestKey = JSON.stringify({
      amountMinor,
      currency: selectedCurrency.value,
      date: settlementDate.value,
      carlosAccountId: carlosAccountId.value,
      danielaAccountId: danielaAccountId.value,
      iouMinor: selectedIou.value,
    })
    if (requestKey !== retryKey) {
      retryKey = requestKey
      retryId = crypto.randomUUID()
    }

    await postTransaction(
      buildSettlementRequest({
        id: retryId ?? crypto.randomUUID(),
        date: settlementDate.value,
        description: t('balances.settlementDescription'),
        amountMinor,
        currency: selectedCurrency.value,
        iouMinor: selectedIou.value,
        carlosAccountId: carlosAccountId.value,
        danielaAccountId: danielaAccountId.value,
      }),
    )
    saved.value = true
    await load()
    closeSettlement()
  } catch {
    saveError.value = true
  } finally {
    submitting.value = false
  }
}

onMounted(load)
</script>

<template>
  <section class="balances" :aria-busy="loading">
    <header>
      <div>
        <h2>{{ t('balances.heading') }}</h2>
        <p>{{ t('balances.subtitle') }}</p>
      </div>
    </header>

    <p v-if="loadFailed" class="banner error">{{ t('balances.loadError') }}</p>
    <template v-else-if="summary">
      <p v-if="summary.provisional" class="banner warning">{{ t('balances.provisional') }}</p>

      <div class="iou-grid">
        <article v-for="balance in summary.iou" :key="balance.currency" class="iou-card">
          <span>{{ iouText(balance.minor) }}</span>
          <strong :class="{ negative: balance.minor < 0 }">
            {{ money(Math.abs(balance.minor), balance.currency) }}
          </strong>
          <button
            v-if="balance.minor !== 0"
            type="button"
            class="primary"
            :data-testid="`balance-settle-${balance.currency}`"
            @click="openSettlement(balance.currency)"
          >
            {{ t('balances.recordPayment') }}
          </button>
          <span v-else class="settled">{{ t('balances.upToDate') }}</span>
        </article>
      </div>

      <article class="card">
        <h3>{{ t('balances.poolHeading') }}</h3>
        <div v-for="balance in summary.pool" :key="balance.currency" class="balance-row">
          <span>{{ balance.currency }}</span>
          <strong>{{ money(balance.minor, balance.currency) }}</strong>
        </div>
      </article>

      <article class="card">
        <h3>{{ t('balances.accountsHeading') }}</h3>
        <div v-for="account in summary.accounts" :key="account.id" class="balance-row">
          <span>{{ accountLabel(account.code) }}</span>
          <strong>{{ money(account.minor, account.currency) }}</strong>
        </div>
      </article>
    </template>

    <p v-if="saved" class="banner success">{{ t('balances.saved') }}</p>

    <form v-if="selectedCurrency" class="settlement" @submit.prevent="submitSettlement">
      <div class="settlement__heading">
        <h3>{{ t('balances.settlementHeading') }}</h3>
        <button type="button" class="close" @click="closeSettlement">×</button>
      </div>
      <p>
        {{
          t(
            settlementDirection(selectedIou) === 'd-to-c'
              ? 'balances.danielaPaysCarlos'
              : 'balances.carlosPaysDaniela',
          )
        }}
      </p>
      <label>
        <span>{{ t('balances.amount') }}</span>
        <input v-model="settlementAmount" inputmode="decimal" required />
      </label>
      <label>
        <span>{{ t('balances.date') }}</span>
        <input v-model="settlementDate" data-testid="settlement-date" type="date" required />
      </label>
      <label>
        <span>{{ t('balances.carlosAccount') }}</span>
        <select v-model="carlosAccountId" required>
          <option value="" disabled>{{ t('balances.select') }}</option>
          <option v-for="account in carlosAccounts" :key="account.id" :value="account.id">
            {{ accountLabel(account.code) }}
          </option>
        </select>
      </label>
      <label>
        <span>{{ t('balances.danielaAccount') }}</span>
        <select v-model="danielaAccountId" required>
          <option value="" disabled>{{ t('balances.select') }}</option>
          <option v-for="account in danielaAccounts" :key="account.id" :value="account.id">
            {{ accountLabel(account.code) }}
          </option>
        </select>
      </label>
      <p v-if="saveError" class="banner error">{{ t('balances.saveError') }}</p>
      <button class="primary submit" data-testid="settlement-submit" :disabled="submitting">
        {{ submitting ? t('balances.saving') : t('balances.save') }}
      </button>
    </form>
  </section>
</template>

<style scoped>
.balances {
  width: min(100%, 560px);
  margin: 0 auto;
  color: #14171c;
}

header {
  margin-bottom: 14px;
}

h2,
h3,
p {
  margin-top: 0;
}

h2 {
  margin-bottom: 2px;
  font-size: 1.25rem;
}

header p {
  margin-bottom: 0;
  color: var(--muted);
  font-size: 0.85rem;
}

.banner {
  border-radius: 14px;
  padding: 11px 13px;
  font-size: 0.85rem;
}

.warning {
  background: #fdf2e1;
  color: #8a4207;
}

.error {
  background: #fdeaea;
  color: #a31d26;
}

.success {
  background: #e7f5ec;
  color: #147537;
}

.iou-grid {
  display: grid;
  gap: 10px;
  margin-bottom: 12px;
}

.iou-card,
.card,
.settlement {
  border: 1px solid #e2e5e9;
  border-radius: 18px;
  background: #fff;
  box-shadow: 0 1px 6px rgb(16 24 40 / 5%);
}

.iou-card {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  padding: 16px;
  color: var(--muted);
  font-size: 0.85rem;
}

.iou-card strong {
  color: #15803d;
  font-size: 1.8rem;
}

.iou-card strong.negative {
  color: #c0262d;
}

.settled {
  color: var(--muted);
}

.card {
  margin-top: 12px;
  padding: 16px;
}

.card h3 {
  margin-bottom: 8px;
  color: var(--muted);
  font-size: 0.75rem;
  letter-spacing: 0.05em;
  text-transform: uppercase;
}

.balance-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid #eef0f3;
  font-size: 0.9rem;
}

.balance-row:last-child {
  border-bottom: 0;
}

button {
  border: 1px solid #dfe3e8;
  border-radius: 11px;
  background: #fff;
  padding: 8px 12px;
  font: inherit;
  cursor: pointer;
}

button.primary {
  border-color: #0d7a69;
  background: #0d7a69;
  color: #fff;
}

.settlement {
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 16px;
  padding: 18px;
}

.settlement__heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.settlement__heading h3 {
  margin-bottom: 0;
}

.close {
  border: 0;
  background: transparent;
  font-size: 1.4rem;
}

.settlement p {
  margin-bottom: 0;
  color: var(--muted);
}

.settlement label {
  display: flex;
  flex-direction: column;
  gap: 5px;
  color: var(--muted);
  font-size: 0.8rem;
  font-weight: 600;
}

.settlement input,
.settlement select {
  min-height: 44px;
  border: 1px solid #e2e5e9;
  border-radius: 12px;
  background: #fff;
  padding: 9px 11px;
  color: #14171c;
  font: inherit;
}

.submit {
  padding: 12px;
  font-weight: 700;
}

@media (min-width: 520px) {
  .iou-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}
</style>
