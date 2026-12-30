<script setup lang="ts">
import type { LiveOpening } from '@finance-wolf/shared'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import { useLoad } from '../../composables/useLoad'
import {
  fetchAccounts,
  fetchTransactions,
  fetchOpening,
  isOpeningRefusal,
  replaceTransaction,
  RequestError,
  reverseTransaction,
  type Account,
} from '../../lib/api'
import { currentPeriod, dayLabel, monthLabel, shiftPeriod } from '../../lib/dates'
import { buildQuickAddPreset, type MovementValues } from '../../lib/quickAdd'
import { createRetryId } from '../../lib/retryId'
import DetailSheet from './DetailSheet.vue'
import EditSheet from './EditSheet.vue'
import type { OpeningRefusal } from './history'
import { historyRows, type HistoryRowModel } from './history'
import HistoryRow from './HistoryRow.vue'
import VoidSheet from './VoidSheet.vue'

type Outcome = 'saved' | 'voided' | 'edited' | 'moved' | 'conflict' | 'noOpening'

/** The month of a movement just saved, which the screen opens on and confirms. */
const props = defineProps<{ savedMonth?: string | undefined }>()
const { t } = useI18n()
let opener: HTMLElement | null = null
const period = ref(props.savedMonth ?? currentPeriod())
const loaded = ref<{ period: string; rows: HistoryRowModel[]; accounts: Account[] } | null>(null)
const showVoided = ref(false)
const detail = ref<HistoryRowModel | null>(null)
const selected = ref<HistoryRowModel | null>(null)
const editing = ref<HistoryRowModel | null>(null)
const submitting = ref(false)
const failed = ref(false)
const refusal = ref<OpeningRefusal | null>(null)
/** Null when none is live, undefined when it could not be read. */
const opening = ref<LiveOpening | null>()
const editSheet = ref<InstanceType<typeof EditSheet> | null>(null)
const notice = ref<{ kind: Outcome; month?: string } | null>(
  props.savedMonth ? { kind: 'saved' } : null,
)
const retry = createRetryId()
// Kept while the screen lives, so reopening a failed edit replays it instead of writing twice.
const reversalRetry = createRetryId()
const entryRetry = createRetryId()
const status = ref<HTMLElement | null>(null)

const { loading, loadFailed, load } = useLoad(async (isCurrent) => {
  const requested = period.value
  const [transactions, accounts, live] = await Promise.all([
    fetchTransactions(),
    fetchAccounts(),
    readOpening(),
  ])
  // A slow answer must not replace a newer one.
  if (!isCurrent()) return
  opening.value = live
  const rows = historyRows(transactions, accounts, live).filter((row) =>
    row.date.startsWith(requested),
  )
  loaded.value = { period: requested, rows, accounts }
})

/** The list is still worth showing without it: the API refuses what needs an answer. */
async function readOpening(): Promise<LiveOpening | null | undefined> {
  try {
    return await fetchOpening()
  } catch {
    return undefined
  }
}

const monthRows = computed(() =>
  loaded.value?.period === period.value ? loaded.value.rows : undefined,
)
const rows = computed(() => monthRows.value?.filter((row) => showVoided.value || !row.voided))

/** The rows under their day; they arrive newest first. */
const days = computed(() => {
  const byDate = new Map<string, HistoryRowModel[]>()
  for (const row of rows.value ?? []) byDate.set(row.date, [...(byDate.get(row.date) ?? []), row])
  return [...byDate].map(([date, listed]) => ({ date, rows: listed }))
})

watch(period, () => {
  notice.value = null
  return load()
})
onMounted(async () => {
  await load()
  await nextTick()
  if (notice.value?.kind === 'saved') status.value?.focus()
})

function openDetail(row: HistoryRowModel, event: Event) {
  // Until the reload after a write ends, the rows still show what was there before it.
  if (submitting.value || loading.value) return
  opener = event.currentTarget as HTMLElement
  detail.value = row
  notice.value = null
}

function closeDetail() {
  detail.value = null
  opener?.focus()
}

/** From the detail of an entry to voiding or correcting it. */
function open(target: 'void' | 'edit') {
  const row = detail.value
  if (!row) return
  detail.value = null
  if (target === 'void') selected.value = row
  else editing.value = row
  failed.value = false
  refusal.value = null
}

function closeSheet() {
  // The outcome belongs to the open sheet, so it stays until the request ends.
  if (submitting.value) return
  selected.value = null
  editing.value = null
  opener?.focus()
  // A failed answer does not mean a failed write, and after a refusal the rows may hold answers
  // about an opening that is gone: show what the server has.
  if (failed.value || refusal.value) void load()
}

/** Closes the sheet and reloads; the row that had focus may be gone, so focus the notice. */
async function finish(kind: Outcome, month?: string) {
  notice.value = month === undefined ? { kind } : { kind, month }
  selected.value = null
  editing.value = null
  await load()
  await nextTick()
  status.value?.focus()
}

async function send(
  write: () => Promise<void>,
  done: () => Promise<void>,
  refused?: () => Promise<void>,
) {
  submitting.value = true
  failed.value = false
  refusal.value = null
  try {
    await write()
    await done()
  } catch (error) {
    // Also a 409, but the entry is untouched: the sheet stays open to fix the date or answer.
    if (refused && isOpeningRefusal(error)) await refused()
    else if (error instanceof RequestError && error.status === 409) {
      await finish(error.code === 'opening_missing' ? 'noOpening' : 'conflict')
    } else failed.value = true
  } finally {
    submitting.value = false
  }
}

/** Reads the opening again, so the sheet asks about the one that is live now. */
async function askAboutOpening(hadAnswer: boolean) {
  const live = await readOpening()
  if (live !== undefined) opening.value = live
  await nextTick()
  const sheet = editSheet.value
  if (!sheet) return
  if (opening.value === null) refusal.value = 'beforeOpening.removed'
  else if (hadAnswer && opening.value) {
    sheet.askAgain()
    refusal.value = 'beforeOpening.changed'
  } else refusal.value = sheet.unanswered() ? 'beforeOpening.answer' : 'errors.beforeCutoff'
}

async function submitVoid() {
  const row = selected.value
  if (!row || submitting.value) return

  await send(
    // Dated as the original, so both cancel inside the same month.
    () => reverseTransaction(row.id, { id: retry.idFor(row.id), date: row.date }),
    async () => {
      retry.reset()
      await finish('voided')
    },
  )
}

function unchanged(before: MovementValues, after: MovementValues): boolean {
  const entries = Object.entries(after)
  const original = new Map<string, unknown>(Object.entries(before))
  return (
    entries.length === original.size && entries.every(([key, value]) => original.get(key) === value)
  )
}

async function submitEdit(values: MovementValues) {
  const row = editing.value
  if (!row?.editable || submitting.value) return
  // Nothing to correct: a reversal and its copy would only add noise.
  if (unchanged(row.editable, values)) return closeSheet()

  const key = `${row.id}:${JSON.stringify(values)}`
  await send(
    () =>
      replaceTransaction(row.id, {
        reversalId: reversalRetry.idFor(key),
        transaction: buildQuickAddPreset({ ...values, id: entryRetry.idFor(key) }),
      }),
    async () => {
      reversalRetry.reset()
      entryRetry.reset()
      const month = values.date.slice(0, 7)
      if (month === row.date.slice(0, 7)) await finish('edited')
      // Spanish month names are lower case inside a sentence.
      else await finish('moved', monthLabel(month).toLocaleLowerCase('es-AR'))
    },
    () => askAboutOpening('beforeOpening' in values),
  )
}
</script>

<template>
  <section class="history" :aria-busy="loading">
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

    <p v-if="notice" ref="status" :class="['message', notice.kind]" role="status" tabindex="-1">
      <AppIcon v-if="notice.kind === 'saved'" name="check" />
      {{ t(`history.notice.${notice.kind}`, { month: notice.month }) }}
    </p>
    <div v-if="loadFailed" class="message error">
      <span>{{ t('history.loadError') }}</span>
      <button type="button" @click="load">{{ t('history.retry') }}</button>
    </div>
    <template v-else-if="rows">
      <template v-if="rows.length">
        <section v-for="day in days" :key="day.date" class="day">
          <h3>{{ dayLabel(day.date) }}</h3>
          <ul class="card">
            <HistoryRow
              v-for="row in day.rows"
              :key="row.id"
              :row="row"
              @open="openDetail(row, $event)"
            />
          </ul>
        </section>
      </template>
      <p v-else class="empty">
        {{ t(monthRows?.length ? 'history.allVoided' : 'history.empty') }}
      </p>
    </template>

    <DetailSheet
      v-if="detail"
      :row="detail"
      @close="closeDetail"
      @edit="open('edit')"
      @void="open('void')"
    />
    <VoidSheet
      v-if="selected"
      :row="selected"
      :submitting="submitting"
      :failed="failed"
      @close="closeSheet"
      @submit="submitVoid"
    />
    <EditSheet
      v-if="editing?.editable && loaded"
      ref="editSheet"
      :initial="editing.editable"
      :debt="editing.debtWithout"
      :accounts="loaded.accounts"
      :submitting="submitting"
      :failed="failed"
      :opening="opening"
      :refusal="refusal"
      @close="closeSheet"
      @submit="submitEdit"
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

h3 {
  margin: 0 0 6px;
  color: var(--muted);
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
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

.voided,
.edited,
.moved {
  background: var(--ok-soft);
  color: var(--ok);
}

.saved {
  display: flex;
  align-items: center;
  gap: 10px;
  border: 1px dashed #d5d9e0;
  background: #f7f8fa;
  font-weight: 600;
}

.saved :deep(.icon) {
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
