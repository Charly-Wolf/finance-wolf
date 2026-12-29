<script setup lang="ts">
import {
  categoryGroups,
  type Category,
  type CategoryGroup,
  type CategoryIcon,
  type IncomeConcept,
} from '@finance-wolf/shared'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import { useLoad } from '../../composables/useLoad'
import {
  createCategory,
  createIncomeConcept,
  deleteCategory,
  deleteIncomeConcept,
  fetchCategories,
  fetchIncomeConcepts,
  RequestError,
  updateCategory,
  updateIncomeConcept,
} from '../../lib/api'
import { createRetryId } from '../../lib/retryId'
import CategorySheet from './CategorySheet.vue'
import { categoryLook } from '../../components/categoryLook'

const { t } = useI18n()
const tabs = ['expense', 'income'] as const
const tab = ref<(typeof tabs)[number]>('expense')
const categories = ref<Category[]>([])
const concepts = ref<IncomeConcept[]>([])
/** The open sheet: what to edit on the current tab, or 'new'. */
const editing = ref<Category | IncomeConcept | 'new'>()
const submitting = ref(false)
const error = ref('')
const retry = createRetryId()

const { loading, loadFailed, load } = useLoad(async (isCurrent) => {
  const [nextCategories, nextConcepts] = await Promise.all([
    fetchCategories(),
    fetchIncomeConcepts(),
  ])
  if (!isCurrent()) return
  categories.value = nextCategories
  concepts.value = nextConcepts
})
onMounted(load)

const isIncome = computed(() => tab.value === 'income')
/** Expense categories by group; income concepts in one list, by name. */
const groups = computed(() => {
  if (isIncome.value) {
    const items = concepts.value
      .filter((item) => !item.archived)
      .sort((a, b) => a.name.localeCompare(b.name, 'es'))
    return items.length > 0 ? [{ group: undefined, items }] : []
  }
  return categoryGroups
    .map((group) => ({
      group,
      items: categories.value.filter((item) => item.group === group && !item.archived),
    }))
    .filter((entry) => entry.items.length > 0)
})
const edited = computed(() => (editing.value === 'new' ? undefined : editing.value))

function open(target: Category | IncomeConcept | 'new') {
  error.value = ''
  retry.reset()
  editing.value = target
}

function close() {
  if (!submitting.value) editing.value = undefined
}

function errorText(cause: unknown): string {
  const code = cause instanceof RequestError ? cause.code : undefined
  if (isIncome.value && code === 'duplicate_name') return t('categories.errors.duplicate_concept')
  if (isIncome.value && code !== 'concept_in_use') return t('categories.errors.unknown_concept')
  const known = ['duplicate_name', 'category_billed', 'category_in_use', 'concept_in_use']
  return t(`categories.errors.${code && known.includes(code) ? code : 'unknown'}`)
}

async function write(request: () => Promise<void>) {
  submitting.value = true
  error.value = ''
  try {
    await request()
    editing.value = undefined
    await load()
  } catch (cause) {
    error.value = errorText(cause)
    // The list may be stale: it decides whether the sheet offers delete or archive.
    if (cause instanceof RequestError && cause.status === 409) await load()
  } finally {
    submitting.value = false
  }
}

function details(item: Category | IncomeConcept): string {
  const extra =
    'group' in item ? (item.turns ? [t('categories.byTurns')] : []) : [t('categories.evenSplit')]
  return [...Object.keys(item.accounts), ...extra].join(' · ')
}

function save(values: {
  name: string
  group?: CategoryGroup
  icon?: CategoryIcon
  turns?: boolean
}) {
  const target = edited.value
  const income = isIncome.value
  if (target) {
    return write(() =>
      income ? updateIncomeConcept(target.id, values) : updateCategory(target.id, values),
    )
  }
  const id = retry.idFor(JSON.stringify([tab.value, values]))
  return write(() =>
    income
      ? createIncomeConcept({ id, ...values })
      : createCategory({ id, ...values, group: values.group ?? 'other' }),
  )
}

function archive() {
  const target = edited.value
  if (!target) return
  const update = isIncome.value ? updateIncomeConcept : updateCategory
  return write(() => update(target.id, { archived: true }))
}

function remove() {
  const target = edited.value
  if (!target) return
  const erase = isIncome.value ? deleteIncomeConcept : deleteCategory
  return write(() => erase(target.id))
}
</script>

<template>
  <section class="categories" :aria-busy="loading">
    <div class="tabs" role="group" :aria-label="t('categories.heading')">
      <button
        v-for="option in tabs"
        :key="option"
        type="button"
        :data-testid="`categories-tab-${option}`"
        :class="{ selected: tab === option }"
        :aria-pressed="tab === option"
        @click="tab = option"
      >
        {{ t(`categories.tabs.${option}`) }}
      </button>
    </div>
    <button type="button" class="new" data-testid="category-new" @click="open('new')">
      <AppIcon name="plus" />
      {{ t(isIncome ? 'categories.newConcept' : 'categories.new') }}
    </button>
    <p v-if="loadFailed" class="error" role="alert">{{ t('categories.loadError') }}</p>
    <p v-else-if="loading && groups.length === 0">{{ t('categories.loading') }}</p>

    <template v-for="entry in groups" :key="entry.group ?? 'income'">
      <h2 v-if="entry.group">{{ t(`categories.groups.${entry.group}`) }}</h2>
      <ul>
        <li v-for="item in entry.items" :key="item.id">
          <span :class="['tile', isIncome ? 'doc' : categoryLook(item.icon).tone]">
            <AppIcon :name="categoryLook(item.icon).name" />
          </span>
          <span class="name">
            <strong>{{ item.name }}</strong>
            <small>{{ details(item) }}</small>
          </span>
          <button
            type="button"
            class="edit"
            :data-testid="`category-edit-${item.id}`"
            :aria-label="t('categories.editLabel', { name: item.name })"
            @click="open(item)"
          >
            {{ t('categories.edit') }}
          </button>
        </li>
      </ul>
    </template>
    <p v-if="isIncome" class="hint">{{ t('categories.incomeSplit') }}</p>

    <CategorySheet
      v-if="editing"
      :category="edited"
      :income="isIncome"
      :submitting="submitting"
      :error="error"
      @close="close"
      @save="save"
      @archive="archive"
      @remove="remove"
    />
  </section>
</template>

<style scoped src="../../components/categoryTones.css"></style>
<style scoped>
.categories {
  display: grid;
  gap: 10px;
}

.tabs {
  display: flex;
  border-radius: 12px;
  background: #e9ebef;
  padding: 3px;
}

.tabs button {
  flex: 1;
  min-height: 38px;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: #4b5563;
  font-size: 13px;
  font-weight: 600;
}

.tabs button.selected {
  background: var(--card);
  color: var(--text);
  box-shadow: var(--shadow);
}

h2,
p,
ul {
  margin: 0;
}

h2 {
  margin-top: 6px;
  color: var(--muted);
  font-size: 12px;
  font-weight: 650;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

ul {
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--card);
  padding: 2px 14px;
  box-shadow: var(--shadow);
  list-style: none;
}

li {
  display: flex;
  align-items: center;
  gap: 12px;
  padding: 10px 0;
}

li + li {
  border-top: 1px solid var(--line);
}

.tile {
  display: grid;
  width: 40px;
  height: 40px;
  flex: none;
  place-items: center;
  border-radius: 12px;
}

.name {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  overflow-wrap: anywhere;
}

small,
.hint {
  color: var(--muted);
  font-size: 12.5px;
}

.new,
.edit {
  min-height: 44px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--card);
  padding: 9px 13px;
  color: var(--text);
  font-weight: 650;
}

.new {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  border-color: var(--brand);
  background: var(--brand);
  color: #fff;
}

.error {
  border-radius: 12px;
  background: var(--bad-soft);
  padding: 10px 12px;
  color: #a31d26;
}
</style>
