<script setup lang="ts">
import type { PulseResponse } from '@finance-wolf/shared'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import ComingSoon from '../../components/ComingSoon.vue'
import CommonTotal from '../../components/CommonTotal.vue'
import OtherPart from '../../components/OtherPart.vue'
import OwnDollars from '../../components/OwnDollars.vue'
import { useViewer } from '../../composables/useViewer'
import { useLoad } from '../../composables/useLoad'
import { useResume } from '../../composables/useResume'
import { fetchPulse } from '../../lib/api'
import { BILLS_ENABLED } from '../../lib/features'
import { formatMoney as money } from '../../lib/money'
import { debtHeadingKey } from '../../lib/debtHeading'
import { commonPesos, personParts } from '../../lib/personAmounts'
import PulseDueCard from './PulseDueCard.vue'

const emit = defineEmits<{ open: ['balances' | 'history' | 'obligations'] }>()
const { t } = useI18n()
const { me, other, otherName, fromMe } = useViewer()
const pulse = ref<PulseResponse | null>(null)

const debts = computed(() => pulse.value?.balances.iou.filter((b) => b.minor !== 0) ?? [])
const common = computed(() => commonPesos(pulse.value?.balances.people ?? []))
const mine = computed(() => personParts(pulse.value?.balances.people ?? [], me.value))
const hers = computed(() => personParts(pulse.value?.balances.people ?? [], other.value))

function iouLabel(minor: number): string {
  return t(fromMe(minor) > 0 ? 'balances.owesMe' : 'balances.iOwe', { name: otherName.value })
}

const { loading, loadFailed, load, refresh } = useLoad(async (isCurrent) => {
  const answer = await fetchPulse()
  // A slow answer must not replace a newer one.
  if (isCurrent()) pulse.value = answer
})

onMounted(load)
useResume(() => {
  if (!loading.value) void refresh()
})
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
        <CommonTotal :minor="common" :part="mine.ars" class="pulse-common" />
        <OwnDollars :parts="mine.foreign" data-testid="pulse-mine" />
        <OtherPart :parts="hers" class="hers" data-testid="pulse-hers" />
        <p v-if="pulse.balances.provisional" class="muted secondary">
          {{ t('pulse.provisional') }}
        </p>
        <div class="linkrow">
          <button
            type="button"
            class="button"
            data-testid="pulse-open-balances"
            @click="emit('open', 'balances')"
          >
            <AppIcon name="wallet" />{{ t('balances.heading') }}
          </button>
          <button
            type="button"
            class="button"
            data-testid="pulse-open-history"
            @click="emit('open', 'history')"
          >
            <AppIcon name="list" />{{ t('history.heading') }}
          </button>
        </div>
      </article>

      <article class="mockup-card" data-testid="pulse-debt">
        <h3>{{ t(debtHeadingKey(pulse.balances.iou)) }}</h3>
        <strong v-if="debts.length === 0" class="even">{{ t('pulse.noDebt') }}</strong>
        <p
          v-for="balance in debts"
          :key="balance.currency"
          :class="['debt', fromMe(balance.minor) > 0 ? 'up' : 'down']"
          :data-testid="`pulse-debt-${balance.currency}`"
        >
          <span>{{ iouLabel(balance.minor) }}</span>
          <strong>{{ money(Math.abs(balance.minor), balance.currency) }}</strong>
        </p>
        <small class="note">{{ t('balances.debtNote') }}</small>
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

.secondary {
  margin: 8px 0 0;
  font-size: 11.5px;
}

.note {
  display: block;
  margin-top: 4px;
  font-size: 11.5px;
}

.even {
  font-size: 18px;
}

.debt {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0 10px;
  margin: 0;
  font-size: 13px;
  font-variant-numeric: tabular-nums;
}

.debt strong {
  font-size: 20px;
  letter-spacing: -0.02em;
}

.pulse-common {
  margin-bottom: 12px;
}

.hers {
  margin-top: 12px;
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
