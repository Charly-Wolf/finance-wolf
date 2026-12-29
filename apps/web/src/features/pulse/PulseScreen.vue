<script setup lang="ts">
import type { PulseResponse } from '@finance-wolf/shared'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import ComingSoon from '../../components/ComingSoon.vue'
import { useViewer } from '../../composables/useViewer'
import { useLoad } from '../../composables/useLoad'
import { fetchPulse } from '../../lib/api'
import { BILLS_ENABLED } from '../../lib/features'
import { formatMoney as money } from '../../lib/money'
import { personAmounts } from '../../lib/personAmounts'
import PulseDueCard from './PulseDueCard.vue'

const emit = defineEmits<{ open: ['balances' | 'history' | 'obligations'] }>()
const { t } = useI18n()
const { me, other, otherName, fromMe } = useViewer()
const pulse = ref<PulseResponse | null>(null)

const debts = computed(() => pulse.value?.balances.iou.filter((b) => b.minor !== 0) ?? [])
const mine = computed(() => personAmounts(pulse.value?.balances.people ?? [], me.value))
const hers = computed(() => personAmounts(pulse.value?.balances.people ?? [], other.value))

function iouLabel(minor: number): string {
  const name = otherName.value
  if (fromMe(minor) > 0) return t('pulse.owesMe', { name })
  if (fromMe(minor) < 0) return t('pulse.iOwe', { name })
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
      <h3 class="area-title area-money">
        <span><AppIcon name="wallet" /></span>{{ t('areas.money.title') }}
      </h3>
      <article class="mockup-card block area-money" data-testid="pulse-money-card">
        <p class="muted small">{{ t('balances.mine') }}</p>
        <strong :class="['balance-amount mine', `person-${me.toLowerCase()}`]">{{
          money(mine.ars, 'ARS')
        }}</strong>
        <strong :class="['mine', `person-${me.toLowerCase()}`]">{{
          money(mine.usd, 'USD')
        }}</strong>
        <strong v-if="mine.eur !== 0" :class="['mine', `person-${me.toLowerCase()}`]">{{
          money(mine.eur, 'EUR')
        }}</strong>
        <small v-if="me === 'D'" class="muted">{{ t('pulse.mineHint') }}</small>
        <div class="pool">
          <div>
            <strong>{{ t('balances.hers', { name: otherName }) }}</strong>
            <small v-if="other === 'D'">{{ t('pulse.hersHint') }}</small>
          </div>
          <div :class="['pool-amounts', `person-${other.toLowerCase()}`]">
            <strong>{{ money(hers.ars, 'ARS') }}</strong>
            <small>{{ money(hers.usd, 'USD') }}</small>
            <small v-if="hers.eur !== 0">{{ money(hers.eur, 'EUR') }}</small>
          </div>
        </div>
        <p class="muted secondary">
          <span
            v-for="balance in debts"
            :key="balance.currency"
            :class="fromMe(balance.minor) > 0 ? 'up' : 'down'"
            :data-testid="`pulse-debt-${balance.currency}`"
          >
            {{ iouLabel(balance.minor) }}
            {{ money(Math.abs(balance.minor), balance.currency) }} {{ t('pulse.included') }}
          </span>
          <span v-if="debts.length === 0">{{ t('pulse.noDebt') }}</span>
          <span v-if="pulse.balances.provisional">{{ t('pulse.provisional') }}</span>
        </p>
        <div class="linkrow">
          <button
            type="button"
            class="button"
            data-testid="pulse-open-balances"
            @click="emit('open', 'balances')"
          >
            <AppIcon name="scale" />{{ t('balances.heading') }}
          </button>
          <button
            type="button"
            class="button"
            data-testid="pulse-open-history"
            @click="emit('open', 'history')"
          >
            <AppIcon name="swap" />{{ t('history.heading') }}
          </button>
        </div>
      </article>

      <h3 class="area-title area-bills">
        <span><AppIcon name="file" /></span>{{ t('areas.bills.title') }}
      </h3>
      <article class="mockup-card block area-bills" data-testid="pulse-month-card">
        <ComingSoon v-if="!BILLS_ENABLED" />
        <template v-else>
          <p class="status-count" data-testid="pulse-summary">
            <strong>{{
              t('pulse.paidSummary', { paid: pulse.month.paid, total: pulse.month.total })
            }}</strong>
          </p>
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
            <span v-if="pulse.month.dueSoon > 0" class="pill warning"
              ><AppIcon name="clock" />{{
                t('pulse.dueSoonCount', { count: pulse.month.dueSoon })
              }}</span
            >
            <span v-if="pulse.month.overdue > 0" class="pill danger"
              ><AppIcon name="alert" />{{
                t('pulse.overdueCount', { count: pulse.month.overdue })
              }}</span
            >
          </div>
          <PulseDueCard :items="pulse.nextDue" @open-obligations="emit('open', 'obligations')" />
        </template>
      </article>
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

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
}

.area-title {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 2px 4px -4px;
  color: var(--area);
  font-size: 17px;
  font-weight: 800;
}

.area-title > span {
  display: grid;
  width: 28px;
  height: 28px;
  place-items: center;
  border-radius: 9px;
  color: #fff;
  background: var(--area);
}

.area-title :deep(.icon) {
  width: 16px;
  height: 16px;
}

.block {
  border-top: 3px solid var(--area);
}

.status-count {
  margin: 0;
}

.status-count strong {
  color: var(--text);
  font-size: 22px;
  font-weight: 750;
  letter-spacing: -0.02em;
}

.progress {
  display: flex;
  height: 8px;
  margin: 8px 0 10px;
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

.status-pills {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border-radius: 999px;
  padding: 4px 9px;
  font-size: 0.75rem;
  font-weight: 650;
}

.pill :deep(.icon) {
  width: 14px;
  height: 14px;
}

.pill.warning {
  color: #8a4207;
  background: var(--warn-soft);
}

.pill.danger {
  color: #a31d26;
  background: var(--bad-soft);
}

.small {
  margin-bottom: 2px;
  font-size: 13px;
}

.balance-amount {
  display: block;
  overflow-wrap: anywhere;
  font-size: 30px;
  font-variant-numeric: tabular-nums;
  letter-spacing: -0.03em;
}

.mine {
  display: block;
  font-variant-numeric: tabular-nums;
}

.person-c,
.person-c strong,
.person-c small {
  color: var(--carlos);
}

.person-d,
.person-d strong,
.person-d small {
  color: var(--dani);
}

.secondary {
  display: flex;
  flex-wrap: wrap;
  gap: 2px 10px;
  margin: 2px 0 0;
  font-size: 11.5px;
}

.pool {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  margin-top: 12px;
  border-top: 1px solid var(--line);
  padding-top: 12px;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.pool small {
  display: block;
  font-size: 11.5px;
}

.pool-amounts {
  text-align: right;
}

.linkrow {
  display: flex;
  gap: 8px;
  margin-top: 12px;
}

.linkrow .button {
  min-height: 44px;
  flex: 1;
  border-color: var(--area);
  color: var(--area);
}

.linkrow :deep(.icon) {
  width: 15px;
  height: 15px;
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

.up {
  color: var(--ok);
}

.down {
  color: var(--bad);
}
</style>
