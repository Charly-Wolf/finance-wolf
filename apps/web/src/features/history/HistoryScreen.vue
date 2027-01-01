<script setup lang="ts">
import { useResume } from '../../composables/useResume'
import type {
  ListedMovement,
  LiveOpening,
  MovementFilter,
  MovementPage,
} from '@finance-wolf/shared'
import { computed, nextTick, onBeforeUnmount, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import { useLoad } from '../../composables/useLoad'
import {
  fetchAccounts,
  fetchMovements,
  fetchOpening,
  isOpeningRefusal,
  replaceTransaction,
  RequestError,
  reverseTransaction,
  type Account,
} from '../../lib/api'
import { currentPeriod, dayLabel, monthInSentence, monthLabel } from '../../lib/dates'
import { buildEntry, type EntryValues } from '../../lib/quickAdd'
import { createRetryId } from '../../lib/retryId'
import DetailSheet from './DetailSheet.vue'
import EditSheet from './EditSheet.vue'
import { activeFilters, periodLabel, type FilterOptions } from './filterLabels'
import FilterSheet from './FilterSheet.vue'
import type { OpeningRefusal } from './history'
import { historyRows, type HistoryRowModel } from './history'
import HistoryRow from './HistoryRow.vue'
import MonthPills from './MonthPills.vue'
import SplitTag from './SplitTag.vue'
import { forgetMovements, movementMemory } from './movementMemory'
import VoidSheet from './VoidSheet.vue'

type Outcome = 'saved' | 'savedMonth' | 'voided' | 'edited' | 'moved' | 'conflict' | 'noOpening'

type Loaded = FilterOptions & {
  key: string
  movements: ListedMovement[]
  nextCursor: string | null
  counts: MovementPage['counts']
  accounts: Account[]
}

/** The month of a movement just saved, which the screen confirms. */
const props = defineProps<{ savedMonth?: string | undefined }>()
const { t } = useI18n()
// A new movement opens the whole list, from the top.
if (props.savedMonth) forgetMovements()
let opener: HTMLElement | null = null
const root = ref<HTMLElement | null>(null)
const filter = ref<MovementFilter>(movementMemory.filter)
const filterKey = computed(() => JSON.stringify(filter.value))
const search = ref(filter.value.q ?? '')
const filtering = ref(false)
const loaded = ref<Loaded | null>(null)
/** The list being extended, so another one is not left waiting for it. */
const extending = ref<Loaded | null>(null)
const loadingMore = computed(() => !!extending.value && extending.value === loaded.value)
const filterButton = ref<HTMLButtonElement | null>(null)
const moreFailed = ref(false)
const detail = ref<HistoryRowModel | null>(null)
const selected = ref<HistoryRowModel | null>(null)
const editing = ref<HistoryRowModel | null>(null)
const submitting = ref(false)
const failed = ref(false)
const refusal = ref<OpeningRefusal | null>(null)
/** Null when none is live, undefined when it could not be read. */
const opening = ref<LiveOpening | null>()
const editSheet = ref<InstanceType<typeof EditSheet> | null>(null)
function savedNotice(month: string | undefined): { kind: Outcome; month?: string } | null {
  if (!month) return null
  return month === currentPeriod()
    ? { kind: 'saved' }
    : { kind: 'savedMonth', month: monthInSentence(month) }
}
const notice = ref(savedNotice(props.savedMonth))
const retry = createRetryId()
// Kept while the screen lives, so reopening a failed edit replays it instead of writing twice.
const reversalRetry = createRetryId()
const entryRetry = createRetryId()
const status = ref<HTMLElement | null>(null)

const { loading, loadFailed, load, refresh } = useLoad(async (isCurrent) => {
  const key = filterKey.value
  const query = filter.value
  const wanted = movementMemory.pages
  const firstPages = async () => {
    let page: MovementPage = await fetchMovements(query)
    const movements = [...page.movements]
    let pages = 1
    // As many as were on show, read again.
    for (; pages < wanted && page.nextCursor; pages += 1) {
      page = await fetchMovements({ ...query, cursor: page.nextCursor })
      movements.push(...page.movements)
    }
    return { page, movements, pages }
  }
  const [{ page, movements, pages }, accounts, live] = await Promise.all([
    firstPages(),
    fetchAccounts(),
    readOpening(),
  ])
  // A slow answer must not replace a newer one.
  if (!isCurrent()) return
  opening.value = live
  movementMemory.pages = pages
  moreFailed.value = false
  loaded.value = { ...page, key, movements, accounts }
})

async function loadMore() {
  const list = loaded.value
  if (!list?.nextCursor || loadingMore.value) return
  extending.value = list
  moreFailed.value = false
  try {
    const page = await fetchMovements({ ...filter.value, cursor: list.nextCursor })
    // Dropped when the list was loaded again meanwhile.
    if (loaded.value !== list) return
    extending.value = null
    loaded.value = {
      ...list,
      movements: [...list.movements, ...page.movements],
      nextCursor: page.nextCursor,
    }
    movementMemory.pages += 1
    // The older entries may belong to a folded month.
    unfold(list.movements.at(-1)?.date.slice(0, 7))
  } catch {
    if (loaded.value === list) moreFailed.value = true
  } finally {
    if (extending.value === list) extending.value = null
  }
}

/** The list is still worth showing without it: the API refuses what needs an answer. */
async function readOpening(): Promise<LiveOpening | null | undefined> {
  try {
    return await fetchOpening()
  } catch {
    return undefined
  }
}

/** What the answer for the filters on show holds. */
const shown = computed(() => (loaded.value?.key === filterKey.value ? loaded.value : undefined))
const rows = computed(
  () => shown.value && historyRows(shown.value.movements, shown.value.accounts, opening.value),
)

/** The rows under their month and day; they arrive newest first. */
const months = computed(() => {
  const byMonth = new Map<string, Map<string, HistoryRowModel[]>>()
  for (const row of rows.value ?? []) {
    const month = row.date.slice(0, 7)
    const days = byMonth.get(month) ?? new Map<string, HistoryRowModel[]>()
    days.set(row.date, [...(days.get(row.date) ?? []), row])
    byMonth.set(month, days)
  }
  return [...byMonth].map(([month, days]) => ({
    month,
    days: [...days].map(([date, listed]) => ({ date, rows: listed })),
  }))
})

const chips = computed(() => activeFilters(t, filter.value, loaded.value ?? undefined))
const narrowed = computed(() => Object.keys(filter.value).some((key) => key !== 'voided'))

const folded = ref(movementMemory.folded)
/** A search or a filter shows every month, so no result is hidden. */
const isOpen = (month: string) => narrowed.value || !folded.value.includes(month)

function unfold(month: string | undefined) {
  folded.value = folded.value.filter((other) => other !== month)
  movementMemory.folded = folded.value
}

function toggleMonth(month: string) {
  if (!folded.value.includes(month)) folded.value = [...folded.value, month]
  else return unfold(month)
  movementMemory.folded = folded.value
}

function closeFilters() {
  filtering.value = false
  filterButton.value?.focus()
}

function applyFilter(next: MovementFilter) {
  closeFilters()
  const q = filter.value.q
  filter.value = q ? { ...next, q } : next
}

function removeFilter(rest: MovementFilter) {
  filter.value = rest
}

let typing: ReturnType<typeof setTimeout> | undefined

function searched(text: string): MovementFilter {
  const rest = { ...filter.value }
  delete rest.q
  const q = text.trim()
  return q ? { ...rest, q } : rest
}

function setSearch(text: string) {
  clearTimeout(typing)
  filter.value = searched(text)
}

/** One request once the typing pauses, not one per letter. */
function type(event: Event) {
  search.value = (event.target as HTMLInputElement).value
  clearTimeout(typing)
  typing = setTimeout(() => setSearch(search.value), 300)
}

function clearSearch() {
  search.value = ''
  setSearch('')
}

function clearFilters() {
  clearTimeout(typing)
  search.value = ''
  filter.value = {}
}

function clearSheet() {
  closeFilters()
  clearFilters()
}

const scroller = () => root.value?.closest('.screen-content')

watch(filterKey, () => {
  movementMemory.filter = filter.value
  movementMemory.pages = 1
  notice.value = null
  return load()
})
// Not under an open sheet: what is being typed would change under the hand.
useResume(() => {
  if (loading.value) return
  if (!detail.value && !selected.value && !editing.value && !filtering.value) void refresh()
})

onMounted(async () => {
  const { scrollTop } = movementMemory
  await load()
  await nextTick()
  const element = scroller()
  if (element) element.scrollTop = scrollTop
  if (notice.value) status.value?.focus()
})
onBeforeUnmount(() => {
  clearTimeout(typing)
  movementMemory.filter = searched(search.value)
  // Left before it loaded, the place kept is still the good one.
  if (loaded.value) movementMemory.scrollTop = scroller()?.scrollTop ?? 0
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

/** Compared as they would be sent: a form also reads what its entry does not use. */
function unchanged(before: EntryValues, after: EntryValues): boolean {
  const entries = Object.entries(buildEntry(after, ''))
  const original = new Map<string, unknown>(Object.entries(buildEntry(before, '')))
  return (
    entries.length === original.size && entries.every(([key, value]) => original.get(key) === value)
  )
}

async function submitEdit(values: EntryValues) {
  const row = editing.value
  if (!row?.editable || submitting.value) return
  // Nothing to correct: a reversal and its copy would only add noise.
  if (unchanged(row.editable, values)) return closeSheet()

  const key = `${row.id}:${JSON.stringify(values)}`
  await send(
    () =>
      replaceTransaction(row.id, {
        reversalId: reversalRetry.idFor(key),
        transaction: buildEntry(values, entryRetry.idFor(key)),
      }),
    async () => {
      reversalRetry.reset()
      entryRetry.reset()
      const month = values.date.slice(0, 7)
      unfold(month)
      if (month === row.date.slice(0, 7)) await finish('edited')
      // Spanish month names are lower case inside a sentence.
      else await finish('moved', monthLabel(month).toLocaleLowerCase('es-AR'))
    },
    () => askAboutOpening('beforeOpening' in values),
  )
}
</script>

<template>
  <section ref="root" class="history" :aria-busy="loading">
    <div class="searchrow">
      <div class="search">
        <AppIcon name="search" />
        <input
          :value="search"
          type="text"
          enterkeyhint="search"
          maxlength="500"
          data-testid="history-search"
          :aria-label="t('history.search')"
          :placeholder="t('history.search')"
          @input="type"
          @keydown.enter="setSearch(search)"
        />
        <button
          v-if="search"
          type="button"
          class="clear"
          data-testid="history-search-clear"
          :aria-label="t('history.clearSearch')"
          @click="clearSearch"
        >
          <AppIcon name="close" />
        </button>
      </div>
      <button
        ref="filterButton"
        type="button"
        :class="['filter', { active: chips.length }]"
        data-testid="history-filter"
        :disabled="!loaded"
        @click="filtering = true"
      >
        <AppIcon name="sliders" />
        {{ chips.length ? t('history.filterCount', { count: chips.length }) : t('history.filter') }}
      </button>
    </div>
    <div v-if="chips.length" class="chips">
      <button
        v-for="chip in chips"
        :key="chip.label"
        type="button"
        class="chip"
        :aria-label="t('history.removeFilter', { filter: chip.label })"
        @click="removeFilter(chip.rest)"
      >
        <!-- The button is already named, so the initials are not read twice. -->
        <SplitTag v-if="chip.split" :row="{ split: chip.split }" aria-hidden="true" />
        <template v-else>{{ chip.label }}</template>
        <AppIcon name="close" />
      </button>
    </div>

    <p v-if="notice" ref="status" :class="['message', notice.kind]" role="status" tabindex="-1">
      <AppIcon v-if="notice.kind === 'saved' || notice.kind === 'savedMonth'" name="check" />
      {{ t(`history.notice.${notice.kind}`, { month: notice.month }) }}
    </p>
    <div v-if="loadFailed" class="message error">
      <span>{{ t('history.loadError') }}</span>
      <button type="button" @click="load">{{ t('history.retry') }}</button>
    </div>
    <p v-else-if="!rows" class="loading" role="status">{{ t('history.loading') }}</p>
    <template v-else>
      <template v-if="rows.length">
        <template v-for="group in months" :key="group.month">
          <h2>
            <span v-if="narrowed" class="month">
              <span class="name">{{ periodLabel(group.month) }}</span>
              <MonthPills v-if="shown?.counts[group.month]" :counts="shown.counts[group.month]!" />
            </span>
            <button
              v-else
              type="button"
              class="month"
              :data-testid="`month-${group.month}`"
              :aria-expanded="isOpen(group.month)"
              @click="toggleMonth(group.month)"
            >
              <span class="name">{{ periodLabel(group.month) }}</span>
              <AppIcon class="fold" name="chevron" />
              <MonthPills v-if="shown?.counts[group.month]" :counts="shown.counts[group.month]!" />
            </button>
          </h2>
          <section v-for="day in isOpen(group.month) ? group.days : []" :key="day.date" class="day">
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
        <template v-if="shown?.nextCursor">
          <p v-if="moreFailed" class="message error" role="alert">{{ t('history.moreError') }}</p>
          <button
            type="button"
            class="more"
            data-testid="history-more"
            :disabled="loadingMore || loading"
            @click="loadMore"
          >
            {{
              t(loadingMore ? 'history.loadingMore' : moreFailed ? 'history.retry' : 'history.more')
            }}
          </button>
        </template>
        <p v-else class="end">{{ t('history.end') }}</p>
      </template>
      <div v-else-if="narrowed" class="nothing">
        <strong>{{ t('history.noResults') }}</strong>
        <p>{{ t('history.noResultsHint') }}</p>
        <button type="button" data-testid="history-clear" @click="clearFilters">
          {{ t('history.clearFilters') }}
        </button>
      </div>
      <p v-else class="empty">
        {{ t(shown?.months.length ? 'history.allVoided' : 'history.empty') }}
      </p>
    </template>

    <FilterSheet
      v-if="filtering && loaded"
      :filter="filter"
      :options="loaded"
      @close="closeFilters"
      @apply="applyFilter"
      @clear="clearSheet"
    />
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

.loading {
  margin: 0;
  padding: 32px 0;
  color: var(--muted);
  font-size: var(--font-m);
  text-align: center;
}

button {
  min-height: 40px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--card);
  padding: 8px 14px;
  color: var(--text);
}

/* Stays in sight while the list scrolls under it. */
.searchrow {
  position: sticky;
  z-index: 2;
  top: 0;
  display: flex;
  gap: 8px;
  margin: -8px -16px;
  background: var(--bg);
  padding: 8px 16px;
}

/* A row reached with the keyboard must not end up behind it. */
.history :deep(li button) {
  scroll-margin-top: 96px;
}

.search {
  display: flex;
  min-width: 0;
  min-height: 44px;
  flex: 1;
  align-items: center;
  gap: 8px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--card);
  padding-left: 12px;
  color: var(--muted);
}

.search:focus-within {
  border-color: var(--area);
  box-shadow: 0 0 0 3px var(--area-soft);
}

.search input {
  min-width: 0;
  flex: 1;
  align-self: stretch;
  border: 0;
  outline: 0;
  background: transparent;
  color: var(--text);
  font-size: var(--font-l);
  text-overflow: ellipsis;
}

.search .clear {
  display: flex;
  width: 44px;
  align-self: stretch;
  align-items: center;
  justify-content: center;
  border: 0;
  background: transparent;
  color: var(--muted);
}

.filter,
.chip {
  display: flex;
  align-items: center;
  gap: 6px;
  white-space: nowrap;
}

.filter {
  min-height: 44px;
}

.filter.active,
.chip {
  border-color: var(--area);
  background: var(--area-soft);
  color: var(--area);
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.chip {
  border-radius: var(--radius-pill);
  font-size: var(--font-m);
  font-weight: 600;
}

h2 {
  margin: 8px 0 0;
  border-radius: var(--radius-control);
  background: var(--area-soft);
  font-size: var(--font-xl);
}

.month {
  display: grid;
  width: 100%;
  min-height: 44px;
  grid-template-columns: 1fr auto;
  align-content: center;
  align-items: center;
  gap: var(--space-xs) var(--space-s);
  border: 0;
  background: transparent;
  padding: var(--space-s) 12px;
  font: inherit;
  text-align: left;
}

.month .pills {
  grid-column: 1 / -1;
}

.month .fold {
  width: 16px;
  height: 16px;
  color: var(--area);
  transform: rotate(90deg);
}

.month[aria-expanded='true'] .fold {
  transform: rotate(-90deg);
}

/* The date stays under the search row, which is 60px tall, while its day scrolls by. */
h3 {
  position: sticky;
  z-index: 1;
  top: 60px;
  margin: 0 -16px;
  background: var(--bg);
  padding: 6px 16px;
  color: var(--muted);
  font-size: var(--font-s);
  font-weight: 700;
  letter-spacing: 0.04em;
  text-transform: uppercase;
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
  border-radius: var(--radius-control);
  padding: 10px 12px;
  font-size: var(--font-l);
}

.voided,
.edited,
.moved {
  background: var(--ok-soft);
  color: var(--ok);
}

.saved,
.savedMonth {
  display: flex;
  align-items: center;
  gap: 10px;
  border: 1px dashed var(--line-strong);
  background: var(--bg);
  font-weight: 600;
}

.saved :deep(.icon),
.savedMonth :deep(.icon) {
  color: var(--ok);
}

.conflict {
  background: var(--warn-soft);
  color: var(--warn-text);
}

.error {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  background: var(--bad-soft);
  color: var(--bad-text);
}

.empty,
.end,
.nothing {
  color: var(--muted);
  text-align: center;
}

.end {
  font-size: var(--font-m);
}

.nothing {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
}

.nothing strong {
  color: var(--text);
}

.nothing p {
  margin: 0;
  font-size: var(--font-m);
}
</style>
