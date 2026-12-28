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

const emit = defineEmits<{ openHistory: [] }>()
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
const mainBalance = computed(() => summary.value?.iou.find((b) => b.currency === 'ARS'))
const otherBalances = computed(() => summary.value?.iou.filter((b) => b.currency !== 'ARS') ?? [])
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
    <p v-if="loadFailed" class="banner error">{{ t('balances.loadError') }}</p>
    <template v-else-if="summary">
      <p v-if="summary.provisional" class="banner warning">{{ t('balances.provisional') }}</p>

      <article v-if="mainBalance" class="card main-balance" data-testid="balance-main">
        <div v-if="mainBalance.minor !== 0" class="direction" aria-hidden="true">
          <span :class="['avatar', mainBalance.minor > 0 ? 'daniela' : 'carlos']">
            {{ mainBalance.minor > 0 ? 'D' : 'C' }}
          </span>
          <span class="arrow">›</span>
          <span :class="['avatar', mainBalance.minor > 0 ? 'carlos' : 'daniela']">
            {{ mainBalance.minor > 0 ? 'C' : 'D' }}
          </span>
        </div>
        <span>{{ iouText(mainBalance.minor) }}</span>
        <strong :class="{ negative: mainBalance.minor < 0 }">
          {{ money(Math.abs(mainBalance.minor), mainBalance.currency) }}
        </strong>
        <div class="others">
          <template v-for="balance in otherBalances" :key="balance.currency">
            <span v-if="balance.minor === 0" class="pill">
              {{ balance.currency }} · {{ t('balances.upToDate') }}
            </span>
          </template>
        </div>
        <button
          v-if="mainBalance.minor !== 0"
          type="button"
          class="primary"
          :data-testid="`balance-settle-${mainBalance.currency}`"
          @click="openSettlement(mainBalance.currency)"
        >
          {{ t('balances.recordPayment') }}
        </button>
        <template v-for="balance in otherBalances" :key="balance.currency">
          <div v-if="balance.minor !== 0" class="other">
            <span>
              {{ iouText(balance.minor) }}
              <b>{{ money(Math.abs(balance.minor), balance.currency) }}</b>
            </span>
            <button
              type="button"
              :aria-label="`${t('balances.recordPayment')} (${balance.currency})`"
              :data-testid="`balance-settle-${balance.currency}`"
              @click="openSettlement(balance.currency)"
            >
              {{ t('balances.settle') }}
            </button>
          </div>
        </template>
      </article>

      <article class="card">
        <h2>
          {{ t('balances.poolHeading') }} <small>{{ t('balances.poolHolder') }}</small>
        </h2>
        <div v-for="balance in summary.pool" :key="balance.currency" class="balance-row">
          <span>{{ t(`balances.poolCurrencies.${balance.currency}`) }}</span>
          <strong>{{ money(balance.minor, balance.currency) }}</strong>
        </div>
      </article>

      <article class="card">
        <h2>{{ t('balances.accountsHeading') }}</h2>
        <div v-for="account in summary.accounts" :key="account.id" class="balance-row">
          <span>{{ accountLabel(t, account.code) }}</span>
          <strong>{{ money(account.minor, account.currency) }}</strong>
        </div>
      </article>
    </template>

    <button
      type="button"
      class="history-link"
      data-testid="open-history"
      @click="emit('openHistory')"
    >
      <span>{{ t('balances.viewHistory') }}</span>
      <span aria-hidden="true">›</span>
    </button>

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
  color: var(--text);
}

.warning {
  background: var(--warn-soft);
  color: #8a4207;
}

.success {
  background: var(--ok-soft);
  color: var(--ok);
}

.card {
  margin-bottom: 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--card);
  padding: 16px;
  box-shadow: var(--shadow);
}

.main-balance {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 6px;
  color: var(--muted);
  font-size: 13px;
  text-align: center;
}

.direction,
.others {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

.avatar {
  display: grid;
  width: 34px;
  height: 34px;
  place-items: center;
  border-radius: 50%;
  font-size: 14px;
  font-weight: 700;
}

.avatar.carlos {
  background: var(--carlos-soft);
  color: var(--carlos);
}

.avatar.daniela {
  background: #f3e8fd;
  color: #7e22ce;
}

.arrow {
  font-size: 22px;
}

.main-balance strong {
  color: var(--ok);
  font-size: 38px;
  letter-spacing: -0.03em;
  overflow-wrap: anywhere;
}

.main-balance strong.negative {
  color: var(--bad);
}

.pill {
  border-radius: 999px;
  background: #eef0f3;
  padding: 4px 9px;
  color: #4b5563;
  font-size: 12px;
  font-weight: 600;
}

.main-balance > button {
  width: 100%;
  margin-top: 10px;
  border-radius: 14px;
  padding: 14px;
  font-size: 15px;
  font-weight: 700;
}

.other {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  border-top: 1px solid var(--line);
  margin-top: 4px;
  padding-top: 10px;
  text-align: left;
}

.other b {
  display: block;
  color: var(--text);
  font-size: 15px;
}

.other button {
  min-height: 40px;
}

.card h2 {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 6px;
  margin: 0 0 6px;
  color: var(--muted);
  font-size: 12px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.card h2 small {
  font-size: 11.5px;
  font-weight: 500;
  letter-spacing: 0;
  text-transform: none;
}

.history-link {
  display: flex;
  width: 100%;
  min-height: 48px;
  align-items: center;
  justify-content: space-between;
  margin-bottom: 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--card);
  padding: 12px 16px;
  color: var(--brand);
  font-weight: 650;
  box-shadow: var(--shadow);
}

.balance-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid var(--line);
  font-size: 13px;
}

.balance-row:last-child {
  border-bottom: 0;
}
</style>
