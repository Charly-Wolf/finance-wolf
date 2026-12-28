<script setup lang="ts">
import { categoryGroups, type Category, type CategoryGroup } from '@finance-wolf/shared'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import { useLoad } from '../../composables/useLoad'
import {
  createCategory,
  deleteCategory,
  fetchCategories,
  RequestError,
  updateCategory,
} from '../../lib/api'
import { createRetryId } from '../../lib/retryId'
import CategorySheet from './CategorySheet.vue'
import { categoryLook } from './icons'

const { t } = useI18n()
const categories = ref<Category[]>([])
/** The open sheet: a category to edit, or 'new'. */
const editing = ref<Category | 'new'>()
const submitting = ref(false)
const error = ref('')
const retry = createRetryId()

const { loading, loadFailed, load } = useLoad(async (isCurrent) => {
  const next = await fetchCategories()
  if (isCurrent()) categories.value = next
})
onMounted(load)

const groups = computed(() =>
  categoryGroups
    .map((group) => ({
      group,
      items: categories.value.filter((item) => item.group === group && !item.archived),
    }))
    .filter((entry) => entry.items.length > 0),
)
const edited = computed(() => (editing.value === 'new' ? undefined : editing.value))

function open(target: Category | 'new') {
  error.value = ''
  retry.reset()
  editing.value = target
}

function close() {
  if (!submitting.value) editing.value = undefined
}

function errorText(cause: unknown): string {
  const code = cause instanceof RequestError ? cause.code : undefined
  const known = ['duplicate_name', 'category_billed', 'category_in_use']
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

function save(values: { name: string; group: CategoryGroup }) {
  const target = edited.value
  if (target) return write(() => updateCategory(target.id, values))
  const id = retry.idFor(JSON.stringify(values))
  return write(() => createCategory({ id, ...values }))
}

function archive() {
  const target = edited.value
  if (target) return write(() => updateCategory(target.id, { archived: true }))
}

function remove() {
  const target = edited.value
  if (target) return write(() => deleteCategory(target.id))
}
</script>

<template>
  <section class="categories" :aria-busy="loading">
    <button type="button" class="new" data-testid="category-new" @click="open('new')">
      <AppIcon name="plus" />
      {{ t('categories.new') }}
    </button>
    <p v-if="loadFailed" class="error" role="alert">{{ t('categories.loadError') }}</p>
    <p v-else-if="loading && categories.length === 0">{{ t('categories.loading') }}</p>

    <template v-for="entry in groups" :key="entry.group">
      <h2>{{ t(`categories.groups.${entry.group}`) }}</h2>
      <ul>
        <li v-for="item in entry.items" :key="item.id">
          <span :class="['tile', categoryLook(item.icon).tone]">
            <AppIcon :name="categoryLook(item.icon).name" />
          </span>
          <span class="name">
            <strong>{{ item.name }}</strong>
            <small>{{ Object.keys(item.accounts).join(' · ') }}</small>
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
    <p class="hint">{{ t('categories.incomeHint') }}</p>

    <CategorySheet
      v-if="editing"
      :category="edited"
      :submitting="submitting"
      :error="error"
      @close="close"
      @save="save"
      @archive="archive"
      @remove="remove"
    />
  </section>
</template>

<style scoped>
.categories {
  display: grid;
  gap: 10px;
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

.elec {
  background: #fef6dc;
  color: #b7791f;
}

.water {
  background: #e3f1fd;
  color: #1d6fd1;
}

.city {
  background: #ecebfd;
  color: #5b50d6;
}

.tax {
  background: #fde9e2;
  color: #c2410c;
}

.doc {
  background: var(--brand-soft);
  color: var(--brand);
}

.work {
  background: #eef0f3;
  color: #475467;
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
