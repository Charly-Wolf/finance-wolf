<script setup lang="ts">
import type { PulseResponse } from '@finance-wolf/shared'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import { useLoad } from '../../composables/useLoad'
import { fetchPulse } from '../../lib/api'
import { formatMoney as money } from '../../lib/money'
import PulseDueCard from './PulseDueCard.vue'

const emit = defineEmits<{ 'open-obligations': [] }>()
const { t } = useI18n()
const pulse = ref<PulseResponse | null>(null)

const arsIou = computed(
  () => pulse.value?.balances.iou.find((balance) => balance.currency === 'ARS')?.minor ?? 0,
)
const arsPool = computed(
  () => pulse.value?.balances.pool.find((balance) => balance.currency === 'ARS')?.minor ?? 0,
)
const otherIou = computed(
  () => pulse.value?.balances.iou.filter((balance) => balance.currency !== 'ARS') ?? [],
)
const otherPool = computed(
  () => pulse.value?.balances.pool.filter((balance) => balance.currency !== 'ARS') ?? [],
)

function iouLabel(minor: number): string {
  if (minor > 0) return t('pulse.danielaOwes')
  if (minor < 0) return t('pulse.carlosOwes')
  return t('pulse.settled')
}

const { loading, loadFailed, load } = useLoad(async () => {
  pulse.value = await fetchPulse()
})

onMounted(load)
</script>

<template>
  <section class="pulse" :aria-busy="loading">
    <h2 class="sr-only" data-testid="pulse-heading">{{ t('pulse.heading') }}</h2>

    <div v-if="loadFailed" class="mockup-card load-error">
      <p>{{ t('pulse.loadError') }}</p>
      <button type="button" class="button primary" @click="load">{{ t('pulse.refresh') }}</button>
    </div>
    <p v-else-if="loading" class="muted">{{ t('pulse.loading') }}</p>

    <template v-else-if="pulse">
      <article class="mockup-card month-card" data-testid="pulse-month-card">
        <h3>
          {{ t('pulse.monthStatus') }}
          <span class="pill neutral">{{ t('pulse.currentPeriod') }}</span>
        </h3>
        <div class="status-count" data-testid="pulse-summary">
          <strong>{{
            t('pulse.paidSummary', { paid: pulse.month.paid, total: pulse.month.total })
          }}</strong>
          <small>{{
            t('pulse.pendingCount', { count: pulse.month.total - pulse.month.paid })
          }}</small>
        </div>
        <div class="progress" aria-hidden="true">
          <span
            v-if="pulse.month.total > 0"
            class="paid"
            :style="{ width: `${(pulse.month.paid / pulse.month.total) * 100}%` }"
          />
          <span
            v-if="pulse.month.total > 0"
            class="soon"
            :style="{ width: `${(pulse.month.dueSoon / pulse.month.total) * 100}%` }"
          />
          <span
            v-if="pulse.month.total > 0"
            class="overdue"
            :style="{ width: `${(pulse.month.overdue / pulse.month.total) * 100}%` }"
          />
        </div>
        <div class="status-pills">
          <span class="pill ok"
            ><AppIcon name="check" />{{ t('pulse.paidCount', { count: pulse.month.paid }) }}</span
          >
          <span class="pill warning"
            ><AppIcon name="clock" />{{
              t('pulse.dueSoonCount', { count: pulse.month.dueSoon })
            }}</span
          >
          <span class="pill danger"
            ><AppIcon name="alert" />{{
              t('pulse.overdueCount', { count: pulse.month.overdue })
            }}</span
          >
        </div>
      </article>

      <div class="balance-grid">
        <article class="mockup-card" data-testid="pulse-balance-card">
          <h3>{{ t('pulse.betweenUs') }}</h3>
          <p class="muted small">{{ iouLabel(arsIou) }}</p>
          <strong class="balance-amount" :class="{ positive: arsIou > 0 }">
            {{ money(Math.abs(arsIou), 'ARS') }}
          </strong>
          <div class="secondary-balances">
            <span v-for="balance in otherIou" :key="balance.currency">
              {{ balance.currency }} {{ money(balance.minor, balance.currency) }}
            </span>
          </div>
          <span v-if="pulse.balances.provisional" class="pill neutral compact">
            {{ t('pulse.provisional') }}
          </span>
        </article>
        <article class="mockup-card" data-testid="pulse-balance-card">
          <h3>{{ t('pulse.pool') }}</h3>
          <p class="muted small">{{ t('pulse.sharedFiftyFifty') }}</p>
          <strong class="balance-amount">{{ money(arsPool, 'ARS') }}</strong>
          <div class="secondary-balances">
            <span v-for="balance in otherPool" :key="balance.currency">
              {{ balance.currency }} {{ money(balance.minor, balance.currency) }}
            </span>
          </div>
          <small class="muted">{{ t('pulse.provisionalBalances') }}</small>
        </article>
      </div>

      <PulseDueCard :items="pulse.nextDue" @open-obligations="emit('open-obligations')" />
    </template>
  </section>
</template>

<style scoped src="./pulse.css"></style>

<style scoped>
.pulse {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.status-count,
.status-pills {
  display: flex;
  align-items: center;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
}

.status-count {
  align-items: baseline;
  gap: 6px;
}

.status-count strong {
  color: var(--text);
  font-size: 30px;
  font-weight: 750;
  letter-spacing: -0.03em;
}

.status-count > span {
  color: var(--muted);
}

.status-count > small {
  margin-left: auto;
  font-size: 13px;
}

.progress {
  display: flex;
  height: 8px;
  margin: 12px 0;
  overflow: hidden;
  border-radius: 999px;
  background: #eef0f3;
}

.progress .paid {
  background: var(--ok);
}

.progress .soon {
  background: #f5b54a;
}

.progress .overdue {
  background: var(--bad);
}

.status-pills,
.balance-grid {
  display: flex;
  gap: 8px;
}

.status-pills {
  flex-wrap: wrap;
  gap: 8px;
}

.pill {
  border-radius: 999px;
  padding: 4px 9px;
  font-size: 0.75rem;
  font-weight: 650;
  background: #eef1f4;
}

.pill :deep(.icon) {
  width: 14px;
  height: 14px;
}

.pill.ok {
  color: var(--ok);
  background: var(--ok-soft);
}

.pill.warning {
  color: var(--warn);
  background: var(--warn-soft);
}

.pill.danger {
  color: var(--bad);
  background: var(--bad-soft);
}

.pill.neutral {
  color: var(--muted);
  background: #eef0f3;
}

.pill.compact {
  margin-top: 10px;
  font-size: 11px;
}

.balance-grid {
  display: flex;
  align-items: stretch;
  gap: 12px;
}

.balance-grid .mockup-card {
  flex: 1;
  min-width: 0;
}

.small {
  font-size: 13px;
}

.balance-amount {
  display: block;
  overflow-wrap: anywhere;
  font-size: 20px;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.025em;
}

.balance-amount.positive {
  color: var(--ok);
}

.secondary-balances {
  display: grid;
  gap: 3px;
  margin-top: 7px;
  color: var(--muted);
  font-size: 11.5px;
}

.load-error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  color: var(--bad);
}

.load-error p {
  margin: 0;
}
</style>
