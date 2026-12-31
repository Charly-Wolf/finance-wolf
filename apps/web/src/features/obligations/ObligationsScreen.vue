<script setup lang="ts">
import type { ObligationListItem, PayObligationRequest } from '@finance-wolf/shared'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import { useLoad } from '../../composables/useLoad'
import {
  fetchAccounts,
  fetchObligations,
  payObligation,
  skipObligation,
  undoSkipObligation,
  type Account,
  isBeforeCutoff,
} from '../../lib/api'
import { currentPeriod, monthLabel, shiftPeriod, shortMonthLabel } from '../../lib/dates'
import { createRetryId } from '../../lib/retryId'
import ObligationRow from './ObligationRow.vue'
import PaymentSheet from './PaymentSheet.vue'

const { t } = useI18n()
let opener: HTMLElement | null = null
const period = ref(currentPeriod())
const obligations = ref<ObligationListItem[]>([])
const accounts = ref<Account[]>([])
const pendingOnly = ref(false)
const selected = ref<ObligationListItem | null>(null)
const submitting = ref(false)
const payFailed = ref(false)
const beforeCutoff = ref(false)
const saved = ref(false)
const retry = createRetryId()

const properties = computed(() =>
  [...new Map(obligations.value.map((item) => [item.property.code, item.property])).entries()].map(
    ([code, property]) => ({ code, name: property.name }),
  ),
)
const visibleObligations = computed(() =>
  obligations.value.filter(
    (item) => !pendingOnly.value || !['paid', 'skipped'].includes(item.status),
  ),
)
const groupedObligations = computed(() =>
  properties.value
    .map((property) => ({
      ...property,
      items: visibleObligations.value.filter((item) => item.property.code === property.code),
    }))
    .filter((group) => group.items.length > 0),
)

const monthOwner = computed(() => {
  const owners = new Set(obligations.value.map((item) => item.responsible))
  return owners.size === 1 ? obligations.value[0]?.responsible : undefined
})

const { loading, loadFailed, load } = useLoad(async () => {
  ;[obligations.value, accounts.value] = await Promise.all([
    fetchObligations(period.value),
    fetchAccounts(),
  ])
})

watch(period, () => {
  saved.value = false
  return load()
})
onMounted(load)

function openPayment(item: ObligationListItem, event: Event) {
  opener = event.currentTarget as HTMLElement
  selected.value = item
  payFailed.value = false
  beforeCutoff.value = false
  saved.value = false
  retry.reset()
}

function closePayment() {
  selected.value = null
  retry.reset()
  opener?.focus()
}

// The request lives here so it still reloads the list if the sheet is closed while it runs.
async function submitPayment(request: Omit<PayObligationRequest, 'id'>) {
  if (!selected.value) return
  const id = retry.idFor(JSON.stringify({ instanceId: selected.value.id, ...request }))

  submitting.value = true
  payFailed.value = false
  beforeCutoff.value = false
  try {
    await payObligation(selected.value.id, { id, ...request })
    saved.value = true
    closePayment()
    await load()
  } catch (error) {
    payFailed.value = true
    beforeCutoff.value = isBeforeCutoff(error)
  } finally {
    submitting.value = false
  }
}

async function skip(item: ObligationListItem) {
  saved.value = false
  try {
    if (item.status === 'skipped') {
      await undoSkipObligation(item.id)
    } else {
      await skipObligation(item.id, { id: crypto.randomUUID() })
    }
    await load()
  } catch {
    loadFailed.value = true
  }
}
</script>

<template>
  <section class="obligations area-bills" :aria-busy="loading">
    <h2 class="sr-only">{{ t('obligations.heading') }}</h2>

    <div
      class="months"
      role="group"
      :aria-label="t('obligations.monthsLabel')"
      data-testid="obligations-month"
    >
      <button
        v-for="offset in [-1, 0, 1, 2]"
        :key="offset"
        type="button"
        :aria-pressed="period === shiftPeriod(currentPeriod(), offset)"
        @click="period = shiftPeriod(currentPeriod(), offset)"
      >
        {{ shortMonthLabel(shiftPeriod(currentPeriod(), offset)) }}
        <template v-if="period === shiftPeriod(currentPeriod(), offset)">
          {{ period.slice(0, 4) }}
        </template>
      </button>
    </div>

    <div class="chips" role="group" :aria-label="t('obligations.filtersLabel')">
      <button type="button" :aria-pressed="!pendingOnly" @click="pendingOnly = false">
        {{ t('obligations.all') }}
      </button>
      <button type="button" :aria-pressed="pendingOnly" @click="pendingOnly = true">
        {{ t('obligations.pending') }}
      </button>
    </div>

    <p v-if="monthOwner && !loading" class="banner" data-testid="month-owner">
      <AppIcon name="repeat" />
      {{
        t('obligations.monthOwner', {
          month: monthLabel(period),
          name: t(`obligations.people.${monthOwner}`),
        })
      }}
    </p>

    <div v-if="loadFailed" class="message error">
      <span>{{ t('obligations.loadError') }}</span>
      <button type="button" class="retry" @click="load">{{ t('pulse.refresh') }}</button>
    </div>
    <p v-if="saved" class="message success" role="status">{{ t('obligations.saved') }}</p>

    <section v-for="group in groupedObligations" :key="group.code">
      <h3>{{ group.name }}</h3>
      <ul class="card">
        <ObligationRow
          v-for="item in group.items"
          :key="item.id"
          :item="item"
          @open="openPayment(item, $event)"
          @skip="skip(item)"
        />
      </ul>
    </section>
    <p v-if="!loading && !loadFailed && groupedObligations.length === 0" class="empty">
      {{ t('obligations.empty') }}
    </p>

    <PaymentSheet
      v-if="selected"
      :key="selected.id"
      :item="selected"
      :accounts="accounts"
      :submitting="submitting"
      :failed="payFailed"
      :before-cutoff="beforeCutoff"
      @close="closePayment"
      @submit="submitPayment"
    />
  </section>
</template>

<style scoped src="./obligations.css"></style>

<style scoped>
.obligations {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

ul {
  list-style: none;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
}

.months {
  display: flex;
  border-radius: var(--radius-control);
  background: var(--neutral-soft);
  padding: 3px;
}

.months button {
  flex: 1;
  border: 0;
  border-radius: var(--radius-control);
  background: transparent;
  color: var(--muted);
  min-height: 36px;
  padding: 7px 0;
}

.months button[aria-pressed='true'] {
  background: var(--card);
  color: var(--text);
  box-shadow: var(--shadow);
}

.chips {
  display: flex;
  flex: none;
  gap: 8px;
  overflow-x: auto;
}

.chips button {
  border-radius: var(--radius-pill);
  color: var(--muted);
  white-space: nowrap;
}

.chips button[aria-pressed='true'] {
  border-color: var(--area);
  background: var(--area);
  color: var(--on-fill);
}

.banner {
  display: flex;
  align-items: center;
  gap: 10px;
  border-radius: var(--radius-panel);
  background: var(--area-soft);
  padding: 10px 12px;
  color: var(--area);
  font-size: var(--font-m);
}

section > h3 {
  margin: 6px 4px 8px;
  font-size: var(--font-l);
  font-weight: 700;
}

.card {
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--card);
  padding: 2px 14px;
  box-shadow: var(--shadow);
}

.success {
  background: var(--ok-soft);
  color: var(--ok);
}

.empty {
  color: var(--muted);
  text-align: center;
}
</style>
