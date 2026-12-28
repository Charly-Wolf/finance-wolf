<script setup lang="ts">
import type { BalancesResponse, Currency } from '@finance-wolf/shared'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useLoad } from '../../composables/useLoad'
import { fetchBalances, postTransaction } from '../../lib/api'
import { formatMoney as money } from '../../lib/money'
import { createRetryId } from '../../lib/retryId'
import { buildSettlementRequest, type SettlementInput } from './balances'
import { accountLabel } from './labels'
import SettlementForm from './SettlementForm.vue'

const { t } = useI18n()
const summary = ref<BalancesResponse | null>(null)
const selectedCurrency = ref<Currency | null>(null)
const submitting = ref(false)
const saveError = ref(false)
const saved = ref(false)
// Remounts the form on each opening, so every field starts fresh.
const openings = ref(0)
const retry = createRetryId()

const selectedIou = computed(
  () =>
    summary.value?.iou.find((balance) => balance.currency === selectedCurrency.value)?.minor ?? 0,
)
const selectedAccounts = computed(
  () =>
    summary.value?.accounts.filter((account) => account.currency === selectedCurrency.value) ?? [],
)
function iouText(minor: number): string {
  if (minor > 0) return t('balances.danielaOwes')
  if (minor < 0) return t('balances.carlosOwes')
  return t('balances.settled')
}

const { loading, loadFailed, load } = useLoad(async () => {
  summary.value = await fetchBalances()
})

function openSettlement(currency: Currency) {
  if (!summary.value) return
  const iou = summary.value.iou.find((balance) => balance.currency === currency)
  if (!iou || iou.minor === 0) return

  selectedCurrency.value = currency
  openings.value += 1
  saveError.value = false
  saved.value = false
}

function closeSettlement() {
  selectedCurrency.value = null
  retry.reset()
}

async function submitSettlement(input: Omit<SettlementInput, 'id' | 'description'>) {
  saveError.value = false
  submitting.value = true
  try {
    await postTransaction(
      buildSettlementRequest({
        ...input,
        id: retry.idFor(JSON.stringify(input)),
        description: t('balances.settlementDescription'),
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
          <span>{{ accountLabel(t, account.code) }}</span>
          <strong>{{ money(account.minor, account.currency) }}</strong>
        </div>
      </article>
    </template>

    <p v-if="saved" class="banner success">{{ t('balances.saved') }}</p>

    <SettlementForm
      v-if="selectedCurrency"
      :key="openings"
      :currency="selectedCurrency"
      :iou-minor="selectedIou"
      :accounts="selectedAccounts"
      :submitting="submitting"
      :failed="saveError"
      @close="closeSettlement"
      @submit="submitSettlement"
    />
  </section>
</template>

<style scoped src="./balances.css"></style>

<style scoped>
.balances {
  width: min(100%, 560px);
  margin: 0 auto;
  color: #14171c;
}

header {
  margin-bottom: 14px;
}

h2 {
  margin-top: 0;
  margin-bottom: 2px;
  font-size: 1.25rem;
}

header p {
  margin-bottom: 0;
  color: var(--muted);
  font-size: 0.85rem;
}

.warning {
  background: #fdf2e1;
  color: #8a4207;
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
.card {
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

@media (min-width: 520px) {
  .iou-grid {
    grid-template-columns: repeat(3, 1fr);
  }
}
</style>
