<script setup lang="ts">
import {
  categoryGroups,
  type Category,
  type CategoryGroup,
  type CategoryIcon,
  type IncomeConcept,
} from '@finance-wolf/shared'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import BottomSheet from '../../components/BottomSheet.vue'
import IconPicker from './IconPicker.vue'

// `category` is read once; without it the sheet creates one. An income concept has neither
// group nor turns.
const props = defineProps<{
  category?: Category | IncomeConcept | undefined
  income?: boolean
  submitting: boolean
  error: string
}>()
const emit = defineEmits<{
  close: []
  save: [values: { name: string; group?: CategoryGroup; icon?: CategoryIcon; turns?: boolean }]
  archive: []
  remove: []
}>()
const { t } = useI18n()
const name = ref(props.category?.name ?? '')
const expense = props.category && 'group' in props.category ? props.category : undefined
const group = ref<CategoryGroup>(expense?.group ?? 'other')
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
          <option v-for="option in categoryGroups" :key="option" :value="option">
            {{ t(`categories.groups.${option}`) }}
          </option>
        </select>
      </label>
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
  font-size: 17px;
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
  font-size: 12.5px;
  font-weight: 600;
}

input,
select {
  width: 100%;
  min-height: 46px;
  border: 1px solid var(--line);
  border-radius: 12px;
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
  font-size: 15px;
}

.switch {
  position: relative;
  width: 44px;
  min-height: 26px;
  height: 26px;
  flex: none;
  margin: 0;
  border: 0;
  border-radius: 13px;
  background: #c3c8d1;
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
  background: #fff;
  content: '';
  transition: transform 0.15s;
}

.switch:checked {
  background: var(--brand);
}

.switch:checked::after {
  transform: translateX(18px);
}

.hint {
  color: var(--muted);
  font-size: 13px;
}

.error {
  border-radius: 12px;
  background: var(--bad-soft);
  padding: 10px 12px;
  color: #a31d26;
  font-size: 14px;
}

.confirm,
.retire {
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--card);
  padding: 14px;
  font-size: 15px;
  font-weight: 700;
}

.confirm {
  border-color: var(--brand);
  background: var(--brand);
  color: #fff;
}

.retire {
  color: var(--bad);
}
</style>
