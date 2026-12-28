<script setup lang="ts">
import type { Currency, PulseResponse } from '@finance-wolf/shared'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from './AppIcon.vue'
import { fetchPulse } from './api'
import { formatMoneyMinor } from './balances'

const emit = defineEmits<{ 'open-obligations': [] }>()
const { t, locale } = useI18n()
const pulse = ref<PulseResponse | null>(null)
const loading = ref(true)
const loadFailed = ref(false)
const copyFailed = ref(false)

const displayLocale = computed(() => (locale.value === 'es' ? 'es-AR' : 'en-US'))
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

function money(minor: number, currency: Currency): string {
  return formatMoneyMinor(minor, currency, displayLocale.value)
}

function iouLabel(minor: number): string {
  if (minor > 0) return t('pulse.danielaOwes')
  if (minor < 0) return t('pulse.carlosOwes')
  return t('pulse.settled')
}

function amountLabel(minor: number | null, currency: Currency): string {
  return minor === null ? t('pulse.amountPending') : money(minor, currency)
}

function dueLabel(status: string): string {
  return t(`obligations.status.${status}`)
}

function dueIcon(label: string): 'drop' | 'building' | 'briefcase' {
  const text = label.toLocaleLowerCase()
  if (text.includes('agua') || text.includes('sanitario') || text.includes('water')) return 'drop'
  if (
    text.includes('abl') ||
    text.includes('municipal') ||
    text.includes('impuesto') ||
    text.includes('tax')
  ) {
    return 'building'
  }
  return 'briefcase'
}

async function load() {
  loading.value = true
  loadFailed.value = false
  try {
    pulse.value = await fetchPulse()
  } catch {
    loadFailed.value = true
  } finally {
    loading.value = false
  }
}

async function copyReference(reference: string) {
  copyFailed.value = false
  try {
    await navigator.clipboard.writeText(reference)
  } catch {
    copyFailed.value = true
  }
}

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

      <article class="mockup-card upcoming" data-testid="pulse-due-card">
        <h3>
          {{ t('pulse.nextDue') }}
          <button
            type="button"
            class="text-button"
            data-testid="pulse-view-all"
            @click="emit('open-obligations')"
          >
            {{ t('pulse.viewAll') }}
          </button>
        </h3>
        <p v-if="pulse.nextDue.length === 0" class="muted">{{ t('pulse.noneDue') }}</p>
        <ul v-else>
          <li v-for="(item, index) in pulse.nextDue" :key="item.id">
            <div class="due-main">
              <span :class="['icon-tile', item.status]"
                ><AppIcon :name="dueIcon(item.label)"
              /></span>
              <div class="due-copy">
                <strong>{{ item.label }}</strong>
                <span
                  :class="{
                    dangerText: item.status === 'overdue',
                    warningText: item.status === 'due-soon',
                  }"
                >
                  {{ dueLabel(item.status) }} · {{ amountLabel(item.expectedMinor, item.currency) }}
                </span>
              </div>
              <span class="avatar">{{ item.responsible }}</span>
            </div>
            <div v-if="index === 0" class="due-actions">
              <a
                v-if="item.biller.portalUrl"
                class="button"
                :href="item.biller.portalUrl"
                target="_blank"
                rel="noreferrer"
              >
                <AppIcon name="external" />{{ t('pulse.portal') }}
              </a>
              <button
                v-if="item.reference"
                type="button"
                class="button"
                data-testid="pulse-copy-reference"
                @click="copyReference(item.reference)"
              >
                <AppIcon name="copy" />{{ item.reference }}
              </button>
              <button
                type="button"
                class="button primary"
                data-testid="pulse-open-obligations"
                @click="emit('open-obligations')"
              >
                {{ t('pulse.pay') }}
              </button>
            </div>
          </li>
        </ul>
        <p v-if="copyFailed" class="error">{{ t('pulse.copyError') }}</p>
      </article>
    </template>
  </section>
</template>

<style scoped>
.pulse {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

.status-count,
.status-pills,
.due-actions {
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

h3,
p {
  margin-top: 0;
}

.muted,
small {
  color: var(--muted);
}

.mockup-card {
  border: 1px solid #e2e5e9;
  border-radius: 18px;
  background: #fff;
  padding: 16px;
  box-shadow:
    0 1px 2px rgb(16 24 40 / 4%),
    0 2px 8px rgb(16 24 40 / 4%);
}

.mockup-card h3 {
  display: flex;
  align-items: center;
  justify-content: space-between;
  margin: 0 0 10px;
  color: var(--muted);
  font-size: 12px;
  font-weight: 650;
  letter-spacing: 0.06em;
  text-transform: uppercase;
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

.upcoming {
  padding-bottom: 6px;
}

ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  padding: 11px 0;
}

li + li {
  border-top: 1px solid var(--line);
}

.due-main {
  display: flex;
  align-items: center;
  gap: 12px;
}

.icon-tile {
  display: grid;
  width: 40px;
  height: 40px;
  flex: none;
  place-items: center;
  border-radius: 12px;
  color: #475467;
  background: #eef0f3;
}

li .icon-tile.overdue {
  color: #5b50d6;
  background: #ecebfd;
}

li .icon-tile.due-soon {
  color: #1d6fd1;
  background: #e3f1fd;
}

.due-copy {
  min-width: 0;
  flex: 1;
  display: grid;
  gap: 3px;
}

.due-copy span {
  color: var(--muted);
  font-size: 12.5px;
}

.due-copy strong {
  font-size: 15px;
}

.avatar {
  display: grid;
  width: 26px;
  height: 26px;
  flex: none;
  place-items: center;
  border-radius: 50%;
  color: var(--carlos);
  background: var(--carlos-soft);
  font-size: 11px;
  font-weight: 700;
}

.due-actions {
  gap: 6px;
  margin-top: 10px;
  padding-left: 52px;
  flex-wrap: wrap;
}

button,
.button {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 5px;
  border: 1px solid #d8dde3;
  border-radius: 11px;
  padding: 7px 10px;
  font: inherit;
  color: inherit;
  background: #fff;
  font-size: 13px;
  font-weight: 650;
  text-decoration: none;
}

.button :deep(.icon) {
  width: 15px;
  height: 15px;
}

.button.primary {
  border-color: var(--brand);
  color: #fff;
  background: var(--brand);
}

.text-button {
  border: 0;
  padding: 4px;
  color: var(--brand);
  background: transparent;
  font-size: 11.5px;
  letter-spacing: 0;
  text-transform: none;
}

.dangerText {
  color: var(--bad) !important;
  font-weight: 700;
}

.warningText {
  color: var(--warn) !important;
  font-weight: 700;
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
