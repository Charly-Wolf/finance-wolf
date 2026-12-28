<script setup lang="ts">
import type { Currency, PulseResponse } from '@finance-wolf/shared'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { fetchPulse } from './api'
import { formatMoneyMinor } from './balances'
import { monthLabel } from './obligations'

const emit = defineEmits<{ 'open-obligations': [] }>()
const { t, locale } = useI18n()
const pulse = ref<PulseResponse | null>(null)
const loading = ref(true)
const loadFailed = ref(false)
const copyFailed = ref(false)

const displayLocale = computed(() => (locale.value === 'es' ? 'es-AR' : 'en-US'))
const periodLabel = computed(() =>
  pulse.value ? monthLabel(pulse.value.period, locale.value as 'es' | 'en') : '',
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
    <header class="pulse-header">
      <div>
        <h2 data-testid="pulse-heading">{{ t('pulse.heading') }}</h2>
        <p>{{ periodLabel }}</p>
      </div>
      <button type="button" class="secondary" @click="load">{{ t('pulse.refresh') }}</button>
    </header>

    <p v-if="loadFailed" class="error">{{ t('pulse.loadError') }}</p>
    <p v-else-if="loading" class="muted">{{ t('pulse.loading') }}</p>

    <template v-else-if="pulse">
      <article class="card status-card">
        <div class="card-heading">
          <h3>{{ t('pulse.monthStatus') }}</h3>
          <span v-if="pulse.balances.provisional" class="pill warning">
            {{ t('pulse.provisional') }}
          </span>
        </div>
        <div class="status-count" data-testid="pulse-summary">
          {{ t('pulse.paidSummary', { paid: pulse.month.paid, total: pulse.month.total }) }}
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
          <span class="pill ok">{{ t('pulse.paidCount', { count: pulse.month.paid }) }}</span>
          <span class="pill warning">{{
            t('pulse.dueSoonCount', { count: pulse.month.dueSoon })
          }}</span>
          <span class="pill danger">{{
            t('pulse.overdueCount', { count: pulse.month.overdue })
          }}</span>
        </div>
      </article>

      <div class="balance-grid">
        <article class="card">
          <h3>{{ t('pulse.betweenUs') }}</h3>
          <div v-for="balance in pulse.balances.iou" :key="balance.currency" class="balance-row">
            <small>{{ balance.currency }}</small>
            <span>{{ iouLabel(balance.minor) }}</span>
            <strong>{{ money(Math.abs(balance.minor), balance.currency) }}</strong>
          </div>
        </article>
        <article class="card">
          <h3>{{ t('pulse.pool') }}</h3>
          <div v-for="balance in pulse.balances.pool" :key="balance.currency" class="balance-row">
            <small>{{ balance.currency }}</small>
            <strong>{{ money(balance.minor, balance.currency) }}</strong>
          </div>
        </article>
      </div>

      <article class="card upcoming">
        <div class="card-heading">
          <h3>{{ t('pulse.nextDue') }}</h3>
          <button
            type="button"
            class="text-button"
            data-testid="pulse-view-all"
            @click="emit('open-obligations')"
          >
            {{ t('pulse.viewAll') }}
          </button>
        </div>
        <p v-if="pulse.nextDue.length === 0" class="muted">{{ t('pulse.noneDue') }}</p>
        <ul v-else>
          <li v-for="item in pulse.nextDue" :key="item.id">
            <div class="due-copy">
              <strong>{{ item.label }}</strong>
              <span :class="{ dangerText: item.status === 'overdue' }">
                {{ dueLabel(item.status) }} · {{ item.dueDate }} ·
                {{ amountLabel(item.expectedMinor, item.currency) }}
              </span>
              <small>{{ item.property.name }} · {{ item.responsible }}</small>
            </div>
            <div class="due-actions">
              <a
                v-if="item.biller.portalUrl"
                class="button-link"
                :href="item.biller.portalUrl"
                target="_blank"
                rel="noreferrer"
              >
                {{ t('pulse.portal') }}
              </a>
              <button
                v-if="item.reference"
                type="button"
                class="secondary"
                data-testid="pulse-copy-reference"
                @click="copyReference(item.reference)"
              >
                {{ t('pulse.copyReference') }}
              </button>
              <button
                type="button"
                class="primary"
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
  width: min(100%, 560px);
  margin: 0 auto;
}

.pulse-header,
.card-heading,
.status-count,
.balance-row,
.due-actions {
  display: flex;
  align-items: center;
}

.pulse-header,
.card-heading {
  justify-content: space-between;
}

h2,
h3,
p {
  margin-top: 0;
}

h2 {
  margin-bottom: 2px;
}

.pulse-header p,
.muted,
small {
  color: #6b7280;
}

.card {
  margin-top: 12px;
  border: 1px solid #e2e5e9;
  border-radius: 16px;
  background: #fff;
  padding: 16px;
  box-shadow: 0 6px 24px rgb(15 23 42 / 5%);
}

.card h3 {
  margin-bottom: 12px;
}

.status-count {
  gap: 8px;
}

.status-count strong {
  font-size: 2rem;
}

.progress {
  display: flex;
  height: 7px;
  margin: 12px 0;
  overflow: hidden;
  border-radius: 999px;
  background: #eef0f3;
}

.progress .paid {
  background: #16806f;
}

.progress .soon {
  background: #df9b25;
}

.progress .overdue {
  background: #c74444;
}

.status-pills,
.balance-grid {
  display: flex;
  gap: 8px;
}

.status-pills {
  flex-wrap: wrap;
}

.pill {
  border-radius: 999px;
  padding: 4px 9px;
  font-size: 0.75rem;
  background: #eef1f4;
}

.pill.ok {
  color: #0b6557;
  background: #e1f4ef;
}

.pill.warning {
  color: #825b16;
  background: #fff2d8;
}

.pill.danger {
  color: #9e3535;
  background: #fde8e8;
}

.balance-grid {
  align-items: stretch;
}

.balance-grid .card {
  flex: 1;
  min-width: 0;
}

.balance-row {
  display: grid;
  grid-template-columns: 38px 1fr;
  gap: 2px 8px;
  padding: 8px 0;
}

.balance-row strong {
  grid-column: 2;
  overflow-wrap: anywhere;
}

ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  padding: 12px 0;
  border-top: 1px solid #edf0f2;
}

.due-copy {
  display: grid;
  gap: 3px;
}

.due-copy span {
  font-size: 0.9rem;
}

.due-actions {
  gap: 6px;
  margin-top: 10px;
  flex-wrap: wrap;
}

button,
.button-link {
  border: 1px solid #d8dde3;
  border-radius: 9px;
  padding: 7px 10px;
  font: inherit;
  color: inherit;
  background: #fff;
  text-decoration: none;
}

button.primary {
  border-color: #0d7a69;
  color: #fff;
  background: #0d7a69;
}

.text-button {
  border: 0;
  padding: 4px;
  color: #0d7a69;
  background: transparent;
}

.dangerText,
.error {
  color: #a93636;
}

@media (max-width: 420px) {
  .balance-grid {
    display: block;
  }
}
</style>
