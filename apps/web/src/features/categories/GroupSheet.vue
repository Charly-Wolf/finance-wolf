<script setup lang="ts">
import type { CategoryGroupEntry } from '@finance-wolf/shared'
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import BottomSheet from '../../components/BottomSheet.vue'

// `group` is read once; without it the sheet creates one.
const props = defineProps<{
  group?: CategoryGroupEntry | undefined
  submitting: boolean
  error: string
}>()
const emit = defineEmits<{ close: []; save: [name: string]; remove: [] }>()
const { t } = useI18n()
const name = ref(props.group?.name ?? '')

function save() {
  const trimmed = name.value.trim()
  if (trimmed && !props.submitting) emit('save', trimmed)
}
</script>

<template>
  <BottomSheet labelledby="group-title" @close="emit('close')" @submit="save">
    <div class="heading">
      <h3 id="group-title">{{ t(group ? 'categories.editGroup' : 'categories.newGroup') }}</h3>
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
      <input v-model="name" data-testid="group-name" maxlength="60" autocomplete="off" required />
    </label>
    <p v-if="error" class="error" role="alert">{{ error }}</p>
    <button class="confirm" data-testid="group-save" :disabled="submitting">
      {{ submitting ? t('categories.saving') : t('categories.save') }}
    </button>
    <button
      v-if="group && !group.used"
      type="button"
      class="retire"
      data-testid="group-delete"
      :disabled="submitting"
      @click="emit('remove')"
    >
      {{ t('categories.deleteGroup') }}
    </button>
    <p v-else-if="group" class="hint">{{ t('categories.groupUsed') }}</p>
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

input {
  width: 100%;
  min-height: 46px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--card);
  padding: 10px 12px;
  color: var(--text);
  font-size: 16px;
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
