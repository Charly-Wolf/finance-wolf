<script setup lang="ts">
import {
  OTHER_GROUP,
  PERSON_NAMES,
  type Category,
  type CategoryGroup,
  type CategoryGroupEntry,
  type CategoryIcon,
  type IncomeConcept,
  type UsedBy,
} from '@finance-wolf/shared'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { fetchCategoryGroups } from '../lib/api'
import AppIcon from './AppIcon.vue'
import BottomSheet from './BottomSheet.vue'
import IconPicker from './IconPicker.vue'

// `category` is read once; without it the sheet creates one. An income concept has neither
// group nor turns.
const props = defineProps<{
  category?: Category | IncomeConcept | undefined
  /** The name a new one starts with. */
  initialName?: string | undefined
  income?: boolean
  submitting: boolean
  error: string
}>()
const emit = defineEmits<{
  close: []
  save: [
    values: {
      name: string
      group?: CategoryGroup
      icon?: CategoryIcon
      turns?: boolean
      usedBy?: UsedBy
    },
  ]
  archive: []
  remove: []
}>()
const { t } = useI18n()
const name = ref(props.category?.name ?? props.initialName ?? '')
const expense = props.category && 'group' in props.category ? props.category : undefined
const group = ref<CategoryGroup>(expense?.group ?? OTHER_GROUP)
const groups = ref<CategoryGroupEntry[]>([])
const groupsFailed = ref(false)
const usedBy = ref<UsedBy>(expense?.usedBy ?? null)
const users = [null, 'C', 'D'] as const
onMounted(async () => {
  if (props.income) return
  try {
    groups.value = await fetchCategoryGroups()
  } catch {
    groupsFailed.value = true
  }
})
const defaultIcon = props.income ? 'wallet' : 'more'
const icon = ref(props.category?.icon ?? defaultIcon)
const turns = ref(expense?.turns ?? false)

/** What the second button does; a category a bill uses has none. */
const retire = computed(() => {
  if (!props.category || expense?.billed) return undefined
  return props.category.used ? 'archive' : 'delete'
})

function save() {
  const trimmed = name.value.trim()
  if (!trimmed || props.submitting) return
  // An untouched icon is not sent, so editing a name never changes it.
  const changed = icon.value !== (props.category?.icon ?? (props.income ? defaultIcon : undefined))
  emit('save', {
    name: trimmed,
    ...(props.income ? {} : { group: group.value }),
    ...(usedBy.value !== (expense?.usedBy ?? null) ? { usedBy: usedBy.value } : {}),
    ...(changed ? { icon: icon.value as CategoryIcon } : {}),
    ...(turns.value !== (expense?.turns ?? false) ? { turns: turns.value } : {}),
  })
}
</script>

<template>
  <BottomSheet labelledby="category-title" @close="emit('close')" @submit="save">
    <div class="heading">
      <h3 id="category-title">
        {{
          t(
            income
              ? category
                ? 'categories.editConcept'
                : 'categories.newConcept'
              : category
                ? 'categories.editTitle'
                : 'categories.newTitle',
          )
        }}
      </h3>
      <button
        type="button"
        class="close"
        :aria-label="t('categories.close')"
        @click="emit('close')"
      >
        <AppIcon name="close" />
      </button>
    </div>
    <label>
      <span>{{ t('categories.name') }}</span>
      <input
        v-model="name"
        data-testid="category-name"
        maxlength="60"
        autocomplete="off"
        required
      />
    </label>
    <template v-if="!income">
      <label>
        <span>{{ t('categories.group') }}</span>
        <select v-model="group" data-testid="category-group">
          <option v-for="option in groups" :key="option.id" :value="option.id">
            {{ option.name }}
          </option>
        </select>
      </label>
      <p v-if="groupsFailed" class="error" role="alert">{{ t('categories.loadError') }}</p>
      <fieldset class="users">
        <legend>{{ t('categories.usedBy') }}</legend>
        <label v-for="option in users" :key="option ?? 'both'">
          <input
            v-model="usedBy"
            type="radio"
            name="category-used-by"
            :value="option"
            :data-testid="`category-used-by-${option ?? 'both'}`"
          />
          <span>{{ option ? PERSON_NAMES[option] : t('categories.usedByBoth') }}</span>
        </label>
      </fieldset>
      <p class="hint">{{ t('categories.usedByHint') }}</p>
      <label class="switch-row">
        <span>{{ t('categories.turns') }}</span>
        <input
          v-model="turns"
          type="checkbox"
          role="switch"
          class="switch"
          data-testid="category-turns"
          aria-describedby="category-turns-hint"
        />
      </label>
      <p id="category-turns-hint" class="hint">{{ t('categories.turnsHint') }}</p>
    </template>
    <IconPicker v-model="icon" />
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <button class="confirm" data-testid="category-save" :disabled="submitting">
      {{ submitting ? t('categories.saving') : t('categories.save') }}
    </button>
    <button
      v-if="retire"
      type="button"
      class="retire"
      :data-testid="`category-${retire}`"
      :disabled="submitting"
      @click="retire === 'archive' ? emit('archive') : emit('remove')"
    >
      {{ t(`categories.${retire}`) }}
    </button>
    <p v-if="retire" class="hint">{{ t(`categories.${retire}Hint`) }}</p>
    <p v-else-if="expense?.billed" class="hint">{{ t('categories.billedHint') }}</p>
  </BottomSheet>
</template>

<style scoped>
h3,
p {
  margin: 0;
}

h3 {
  font-size: var(--font-xl);
}

.heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.close {
  display: flex;
  width: 44px;
  height: 44px;
  align-items: center;
  justify-content: center;
  border: 0;
  background: transparent;
  color: var(--muted);
}

label {
  display: flex;
  flex-direction: column;
  gap: 6px;
  color: var(--muted);
  font-size: var(--font-m);
  font-weight: 600;
}

input,
select {
  width: 100%;
  min-height: 46px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--card);
  padding: 10px 12px;
  color: var(--text);
  font-size: 16px;
}

.switch-row {
  flex-direction: row;
  align-items: center;
  justify-content: space-between;
  gap: 12px;
  min-height: 44px;
  color: var(--text);
  font-size: var(--font-l);
}

.switch {
  position: relative;
  width: 44px;
  min-height: 26px;
  height: 26px;
  flex: none;
  margin: 0;
  border: 0;
  border-radius: var(--radius-control);
  background: var(--line-strong);
  padding: 0;
  appearance: none;
  cursor: pointer;
}

.switch::after {
  position: absolute;
  top: 3px;
  left: 3px;
  width: 20px;
  height: 20px;
  border-radius: 50%;
  background: var(--card);
  content: '';
  transition: transform 0.15s;
}

.switch:checked {
  background: var(--brand);
}

.switch:checked::after {
  transform: translateX(18px);
}

.users {
  display: flex;
  gap: 3px;
  margin: 0;
  border: 0;
  border-radius: var(--radius-control);
  background: var(--neutral-soft);
  padding: 3px;
}

.users legend {
  margin-bottom: 6px;
  padding: 0;
  color: var(--muted);
  font-size: var(--font-m);
  font-weight: 600;
}

.users label {
  position: relative;
  flex: 1;
}

.users input {
  position: absolute;
  inset: 0;
  opacity: 0;
}

.users span {
  display: grid;
  min-height: 38px;
  place-items: center;
  border-radius: var(--radius-control);
}

.users input:checked + span {
  background: var(--card);
  color: var(--text);
  box-shadow: var(--shadow);
}

.users input:focus-visible + span {
  outline: 2px solid var(--brand);
}

.hint {
  color: var(--muted);
  font-size: var(--font-m);
}

.error {
  border-radius: var(--radius-control);
  background: var(--bad-soft);
  padding: 10px 12px;
  color: var(--bad-text);
  font-size: var(--font-l);
}

.confirm,
.retire {
  border: 1px solid var(--line);
  border-radius: var(--radius-panel);
  background: var(--card);
  padding: 14px;
  font-size: var(--font-l);
  font-weight: 700;
}

.confirm {
  border-color: var(--brand);
  background: var(--brand);
  color: var(--on-fill);
}

.retire {
  color: var(--bad);
}
</style>
