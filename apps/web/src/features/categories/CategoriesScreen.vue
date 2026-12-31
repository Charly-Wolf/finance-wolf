<script setup lang="ts">
import {
  OTHER_GROUP,
  PERSON_NAMES,
  type CategoryGroupEntry,
  type Category,
  type CategoryGroup,
  type CategoryIcon,
  type UsedBy,
  type IncomeConcept,
} from '@finance-wolf/shared'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import { useLoad } from '../../composables/useLoad'
import {
  createCategory,
  createCategoryGroup,
  deleteCategoryGroup,
  fetchCategoryGroups,
  updateCategoryGroup,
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
import { categoryErrorKey } from '../../components/categoryError'
import { categoryLook } from '../../components/categoryLook'
import CategorySheet from '../../components/CategorySheet.vue'
import GroupSheet from './GroupSheet.vue'

const { t } = useI18n()
const tabs = ['expense', 'income'] as const
const tab = ref<(typeof tabs)[number]>('expense')
const categories = ref<Category[]>([])
const concepts = ref<IncomeConcept[]>([])
const categoryGroups = ref<CategoryGroupEntry[]>([])
/** The group sheet: the group to edit, or 'new'. */
const editingGroup = ref<CategoryGroupEntry | 'new'>()
const editedGroup = computed(() => (editingGroup.value === 'new' ? undefined : editingGroup.value))
/** The open sheet: what to edit on the current tab, or 'new'. */
const editing = ref<Category | IncomeConcept | 'new'>()
const submitting = ref(false)
const error = ref('')
const retry = createRetryId()

const { loading, loadFailed, load } = useLoad(async (isCurrent) => {
  const [nextCategories, nextConcepts, nextGroups] = await Promise.all([
    fetchCategories(),
    fetchIncomeConcepts(),
    fetchCategoryGroups(),
  ])
  if (!isCurrent()) return
  categories.value = nextCategories
  concepts.value = nextConcepts
  categoryGroups.value = nextGroups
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
  // An empty group is listed too: it is where it can be renamed or deleted.
  return categoryGroups.value.map((group) => ({
    group,
    items: categories.value.filter((item) => item.group === group.id && !item.archived),
  }))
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

async function write(request: () => Promise<void>) {
  submitting.value = true
  error.value = ''
  try {
    await request()
    editing.value = undefined
    await load()
  } catch (cause) {
    error.value = t(categoryErrorKey(cause, isIncome.value))
    // The list may be stale: it decides whether the sheet offers delete or archive.
    if (cause instanceof RequestError && cause.status === 409) await load()
  } finally {
    submitting.value = false
  }
}

function openGroup(target: CategoryGroupEntry | 'new') {
  error.value = ''
  retry.reset()
  editingGroup.value = target
}

function closeGroup() {
  if (!submitting.value) editingGroup.value = undefined
}

async function writeGroup(request: () => Promise<void>) {
  submitting.value = true
  error.value = ''
  try {
    await request()
    editingGroup.value = undefined
    await load()
  } catch (cause) {
    const duplicate = cause instanceof RequestError && cause.code === 'duplicate_name'
    error.value = t(duplicate ? 'categories.duplicateGroup' : categoryErrorKey(cause, false))
    // The list may be stale: it decides whether the sheet offers to delete.
    if (cause instanceof RequestError && cause.status === 409) await load()
  } finally {
    submitting.value = false
  }
}

function saveGroup(name: string) {
  const target = editedGroup.value
  if (target) return writeGroup(() => updateCategoryGroup(target.id, { name }))
  const id = retry.idFor(JSON.stringify(['group', name]))
  return writeGroup(() => createCategoryGroup({ id, name }))
}

function removeGroup() {
  const target = editedGroup.value
  if (target) return writeGroup(() => deleteCategoryGroup(target.id))
}

function details(item: Category | IncomeConcept): string {
  const extra =
    'group' in item ? (item.turns ? [t('categories.byTurns')] : []) : [t('categories.evenSplit')]
  if ('usedBy' in item && item.usedBy) {
    extra.push(t('categories.onlyUsedBy', { name: PERSON_NAMES[item.usedBy] }))
  }
  return [...Object.keys(item.accounts), ...extra].join(' · ')
}

function save(values: {
  name: string
  group?: CategoryGroup
  icon?: CategoryIcon
  turns?: boolean
  usedBy?: UsedBy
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
    <button
      v-if="!isIncome"
      type="button"
      class="edit"
      data-testid="group-new"
      @click="openGroup('new')"
    >
      {{ t('categories.newGroup') }}
    </button>
    <p v-if="loadFailed" class="error" role="alert">{{ t('categories.loadError') }}</p>
    <p v-else-if="loading && groups.length === 0">{{ t('categories.loading') }}</p>

    <template v-for="entry in groups" :key="entry.group?.id ?? 'income'">
      <div v-if="entry.group" class="group-head">
        <h2>{{ entry.group.name }}</h2>
        <button
          v-if="entry.group.id !== OTHER_GROUP"
          type="button"
          class="edit"
          :data-testid="`group-edit-${entry.group.id}`"
          :aria-label="t('categories.editGroupLabel', { name: entry.group.name })"
          @click="openGroup(entry.group)"
        >
          {{ t('categories.editGroup') }}
        </button>
      </div>
      <p v-if="entry.items.length === 0" class="hint">{{ t('categories.emptyGroup') }}</p>
      <ul v-else>
        <li v-for="item in entry.items" :key="item.id">
          <span
            :class="[
              'tile',
              isIncome && categoryLook(item.icon).tone !== 'logo'
                ? 'doc'
                : categoryLook(item.icon).tone,
            ]"
          >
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

    <GroupSheet
      v-if="editingGroup"
      :group="editedGroup"
      :submitting="submitting"
      :error="error"
      @close="closeGroup"
      @save="saveGroup"
      @remove="removeGroup"
    />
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
  border-radius: var(--radius-control);
  background: var(--neutral-soft);
  padding: 3px;
}

.tabs button {
  flex: 1;
  min-height: 38px;
  border: 0;
  border-radius: var(--radius-control);
  background: transparent;
  color: var(--muted);
  font-size: var(--font-m);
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

.group-head {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  min-height: 44px;
}

h2 {
  margin-top: 6px;
  color: var(--muted);
  font-size: var(--font-s);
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
  border-radius: var(--radius-control);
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
  font-size: var(--font-m);
}

.new,
.edit {
  min-height: 44px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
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
  color: var(--on-fill);
}

.error {
  border-radius: var(--radius-control);
  background: var(--bad-soft);
  padding: 10px 12px;
  color: var(--bad-text);
}
</style>
