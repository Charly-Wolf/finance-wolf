<script setup lang="ts">
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { useLoad } from '../../composables/useLoad'
import { fetchAccounts, fetchTransactions, RequestError, reverseTransaction } from '../../lib/api'
import { currentPeriod, monthBounds, monthLabel, shiftPeriod } from '../../lib/dates'
import { createRetryId } from '../../lib/retryId'
import { historyRows, type HistoryRowModel } from './history'
import HistoryRow from './HistoryRow.vue'
import VoidSheet from './VoidSheet.vue'

const emit = defineEmits<{ back: [] }>()
const { t } = useI18n()
let opener: HTMLElement | null = null
const period = ref(currentPeriod())
const loaded = ref<{ period: string; rows: HistoryRowModel[] } | null>(null)
const showVoided = ref(false)
const selected = ref<HistoryRowModel | null>(null)
const submitting = ref(false)
const voidFailed = ref(false)
const notice = ref<'voided' | 'conflict' | null>(null)
const retry = createRetryId()
const status = ref<HTMLElement | null>(null)

const { loading, loadFailed, load } = useLoad(async (isCurrent) => {
  const requested = period.value
  const { from, to } = monthBounds(requested)
  const [transactions, accounts] = await Promise.all([fetchTransactions(from, to), fetchAccounts()])
  // A slow answer must not replace a newer one.
  if (!isCurrent()) return
  loaded.value = { period: requested, rows: historyRows(transactions, accounts) }
})

const monthRows = computed(() =>
  loaded.value?.period === period.value ? loaded.value.rows : undefined,
)
const rows = computed(() => monthRows.value?.filter((row) => showVoided.value || !row.voided))

watch(period, () => {
  notice.value = null
  return load()
})
onMounted(load)

function openVoid(row: HistoryRowModel, event: Event) {
  opener = event.currentTarget as HTMLElement
  selected.value = row
  voidFailed.value = false
  notice.value = null
}

function closeVoid() {
  // The outcome belongs to the open sheet, so it stays until the request ends.
  if (submitting.value) return
  selected.value = null
  opener?.focus()
}

/** Closes the sheet and reloads; the row that had focus may be gone, so focus the notice. */
async function finishVoid(outcome: 'voided' | 'conflict') {
  notice.value = outcome
  selected.value = null
  await load()
  await nextTick()
  status.value?.focus()
}

async function submitVoid() {
  const row = selected.value
  if (!row || submitting.value) return

  submitting.value = true
  voidFailed.value = false
  try {
    // Dated as the original, so both cancel inside the same month.
    await reverseTransaction(row.id, { id: retry.idFor(row.id), date: row.date })
    retry.reset()
    await finishVoid('voided')
  } catch (error) {
    if (error instanceof RequestError && error.status === 409) await finishVoid('conflict')
    else voidFailed.value = true
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <section class="history" :aria-busy="loading">
    <button type="button" class="back" data-testid="history-back" @click="emit('back')">
      ‹ {{ t('history.back') }}
    </button>

    <div class="month">
      <button
        type="button"
        data-testid="history-previous"
        :aria-label="t('history.previousMonth')"
        @click="period = shiftPeriod(period, -1)"
      >
        ‹
      </button>
      <h2 aria-live="polite">{{ monthLabel(period) }}</h2>
      <button
        type="button"
        data-testid="history-next"
        :aria-label="t('history.nextMonth')"
        @click="period = shiftPeriod(period, 1)"
      >
        ›
      </button>
    </div>

    <label class="toggle">
      <input v-model="showVoided" type="checkbox" data-testid="history-show-voided" />
      {{ t('history.showVoided') }}
    </label>

    <p v-if="notice" ref="status" :class="['message', notice]" role="status" tabindex="-1">
      {{ t(`history.notice.${notice}`) }}
    </p>
    <div v-if="loadFailed" class="message error">
      <span>{{ t('history.loadError') }}</span>
      <button type="button" @click="load">{{ t('history.retry') }}</button>
    </div>
    <template v-else-if="rows">
      <ul v-if="rows.length" class="card">
        <HistoryRow v-for="row in rows" :key="row.id" :row="row" @void="openVoid(row, $event)" />
      </ul>
      <p v-else class="empty">
        {{ t(monthRows?.length ? 'history.allVoided' : 'history.empty') }}
      </p>
    </template>

    <VoidSheet
      v-if="selected"
      :row="selected"
      :submitting="submitting"
      :failed="voidFailed"
      @close="closeVoid"
      @submit="submitVoid"
    />
  </section>
</template>

<style scoped>
.history {
  display: flex;
  width: min(100%, 560px);
  flex-direction: column;
  gap: 12px;
  margin: 0 auto;
  color: var(--text);
}

button {
  min-height: 40px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--card);
  padding: 8px 14px;
  color: var(--text);
}

.back {
  align-self: flex-start;
  border: 0;
  background: transparent;
  padding-left: 0;
  color: var(--brand);
  font-weight: 650;
}

.month {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

h2 {
  margin: 0;
  font-size: 16px;
}

.toggle {
  display: flex;
  min-height: 32px;
  align-items: center;
  gap: 8px;
  color: var(--muted);
  font-size: 13px;
}

.card {
  margin: 0;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--card);
  padding: 2px 14px;
  box-shadow: var(--shadow);
  list-style: none;
}

.message {
  margin: 0;
  border-radius: 12px;
  padding: 10px 12px;
  font-size: 14px;
}

.voided {
  background: var(--ok-soft);
  color: var(--ok);
}

.conflict {
  background: var(--warn-soft);
  color: #8a4207;
}

.error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  background: var(--bad-soft);
  color: #a31d26;
}

.empty {
  color: var(--muted);
  text-align: center;
}
</style>
