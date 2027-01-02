<script setup lang="ts">
import { computed, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from './AppIcon.vue'
import BottomSheet from './BottomSheet.vue'
import { categoryLook } from './categoryLook'

export interface PickerOption {
  id: string
  name: string
  /** The name, with its group when two share it. */
  label: string
  icon: string
  /** The tile colour, when it is not the icon's own. */
  tone?: string
}
export interface PickerGroup {
  key: string
  name?: string
  options: PickerOption[]
}

// A list to search, with the option to create what was typed. The attributes go to the field.
defineOptions({ inheritAttrs: false })
const props = defineProps<{
  testid: string
  title: string
  groups: PickerGroup[]
  value: string
  /** What the last row says while nothing is typed. */
  newLabel?: string
  creatable?: boolean
}>()
const emit = defineEmits<{ choose: [id: string]; create: [name: string] }>()
const { t } = useI18n()

const field = ref<HTMLButtonElement | null>(null)
const open = ref(false)
const query = ref('')
const appShell = () => field.value?.closest('.phone-shell') ?? 'body'
const plain = (text: string) =>
  text
    .normalize('NFD')
    .replace(/\p{Diacritic}/gu, '')
    .trim()
    .toLowerCase()

const look = (option: PickerOption) => ({
  name: categoryLook(option.icon).name,
  tone: option.tone ?? categoryLook(option.icon).tone,
})
const all = computed(() => props.groups.flatMap((group) => group.options))
const chosen = computed(() => all.value.find((option) => option.id === props.value))
const found = computed(() => {
  const wanted = plain(query.value)
  return props.groups
    .map((group) => ({
      ...group,
      options: plain(group.name ?? '').includes(wanted)
        ? group.options
        : group.options.filter((option) => plain(option.label).includes(wanted)),
    }))
    .filter((group) => group.options.length > 0)
})
const offersCreation = computed(
  () => props.creatable && !all.value.some((option) => plain(option.name) === plain(query.value)),
)

function show() {
  query.value = ''
  open.value = true
}

function close() {
  open.value = false
  void nextTick(() => field.value?.focus({ preventScroll: true }))
}

function choose(id: string) {
  emit('choose', id)
  close()
}

function create() {
  open.value = false
  emit('create', query.value.trim())
}

/** The enter key of the keyboard. */
function submit() {
  if (!query.value.trim()) return
  const matches = found.value.flatMap((group) => group.options)
  const exact = matches.find((option) => plain(option.name) === plain(query.value))
  const first = exact ?? matches[0]
  if (first) choose(first.id)
  else if (offersCreation.value) create()
}
</script>

<template>
  <button
    ref="field"
    type="button"
    class="field-button"
    aria-haspopup="dialog"
    :aria-label="`${title}: ${chosen?.label ?? t('quickAdd.select')}`"
    v-bind="$attrs"
    :data-testid="testid"
    :value="value"
    @click="show"
  >
    <span v-if="chosen" :class="['tile', 'small', look(chosen).tone]">
      <AppIcon :name="look(chosen).name" />
    </span>
    <span :class="['text', { blank: !chosen }]">{{ chosen?.label ?? t('quickAdd.select') }}</span>
    <AppIcon name="chevron" class="chevron" />
  </button>
  <!-- Outside the form around the field: they cannot be nested. -->
  <Teleport v-if="open" :to="appShell()">
    <BottomSheet class="picker" :labelledby="`${testid}-title`" @close="close" @submit="submit">
      <div class="top">
        <div class="heading">
          <h3 :id="`${testid}-title`">{{ title }}</h3>
          <button type="button" class="close" :aria-label="t('categories.close')" @click="close">
            <AppIcon name="close" />
          </button>
        </div>
        <label class="search">
          <AppIcon name="search" />
          <input
            v-model="query"
            type="search"
            maxlength="60"
            enterkeyhint="done"
            autocomplete="off"
            data-testid="picker-search"
            :placeholder="t('picker.search')"
            :aria-label="t('picker.search')"
          />
        </label>
      </div>
      <p v-if="query.trim() && !found.length" class="none">{{ t('picker.none') }}</p>
      <div v-for="group in found" :key="group.key" role="group" :aria-label="group.name">
        <p v-if="group.name" class="group" aria-hidden="true">{{ group.name }}</p>
        <button
          v-for="option in group.options"
          :key="option.id"
          type="button"
          class="row"
          :class="{ selected: option.id === value }"
          :aria-pressed="option.id === value"
          :value="option.id"
          data-testid="picker-option"
          @click="choose(option.id)"
        >
          <span :class="['tile', look(option).tone]"><AppIcon :name="look(option).name" /></span>
          <span class="text">{{ option.label }}</span>
          <AppIcon v-if="option.id === value" name="check" />
        </button>
      </div>
      <button
        v-if="offersCreation"
        type="button"
        class="row new"
        data-testid="picker-create"
        @click="create"
      >
        <span class="tile doc"><AppIcon name="plus" /></span>
        <span class="text">{{
          query.trim() ? t('picker.create', { name: query.trim() }) : newLabel
        }}</span>
      </button>
    </BottomSheet>
  </Teleport>
</template>

<style scoped src="./categoryTones.css"></style>
<style scoped>
button {
  border: 0;
  background: transparent;
  color: var(--text);
  font: inherit;
  cursor: pointer;
}

.field-button,
.row {
  display: flex;
  width: 100%;
  align-items: center;
  gap: var(--space-s);
  text-align: left;
}

.field-button {
  min-height: 46px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--card);
  padding: 6px 12px;
  font-size: var(--font-l);
}

.field-button[data-invalid] {
  border-color: var(--bad);
}

.text {
  min-width: 0;
  flex: 1;
  overflow-wrap: break-word;
}

.blank,
.chevron {
  color: var(--muted);
}

.chevron {
  width: 16px;
  height: 16px;
  flex: none;
  transform: rotate(90deg);
}

.tile {
  display: grid;
  width: 36px;
  height: 36px;
  flex: none;
  place-items: center;
  border-radius: var(--radius-control);
}

.tile.small {
  width: 30px;
  height: 30px;
}

.tile.small.logo .icon {
  width: 28px;
  height: 28px;
}

/* A fixed height, so that the search box and what it finds stay above the keyboard. */
.picker :deep(.sheet) {
  height: 94%;
}

.top {
  position: sticky;
  z-index: 1;
  top: -18px;
  display: flex;
  flex-direction: column;
  gap: var(--space-s);
  margin: -18px 0 0;
  background: var(--card);
  padding-top: 18px;
}

.heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

h3,
p {
  margin: 0;
}

h3 {
  font-size: var(--font-xl);
}

.close {
  display: flex;
  width: 44px;
  height: 44px;
  align-items: center;
  justify-content: center;
  color: var(--muted);
}

.search {
  display: flex;
  min-height: 46px;
  align-items: center;
  gap: var(--space-s);
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  padding: 0 12px;
  color: var(--muted);
}

.search:focus-within {
  border-color: var(--brand);
}

.search input {
  min-width: 0;
  flex: 1;
  border: 0;
  background: transparent;
  color: var(--text);
  font: inherit;
  font-size: 16px;
  outline: none;
}

.group,
.none {
  color: var(--muted);
  font-size: var(--font-m);
  font-weight: 600;
}

.row {
  min-height: 48px;
  border-radius: var(--radius-control);
  padding: 4px 6px;
  font-size: var(--font-l);
}

.row.selected {
  background: var(--brand-soft);
}

.row.new {
  color: var(--brand);
  font-weight: 700;
}
</style>
