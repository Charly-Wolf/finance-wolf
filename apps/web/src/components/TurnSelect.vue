<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import type { TurnChoice } from '../lib/turn'

// Blank while the month's turn is not known.
const turn = defineModel<TurnChoice>({ required: true })
defineProps<{
  testid: string
  hint?: string | undefined
  /** Attributes of the select, as when it has a message. */
  field?: Record<string, unknown>
}>()
const { t } = useI18n()
const options = ['C', 'D', 'none'] as const
</script>

<template>
  <label class="turn">
    <span>{{ t('turn.label') }}</span>
    <select v-model="turn" :data-testid="testid" v-bind="field">
      <option value="" disabled>{{ t('turn.unknown') }}</option>
      <option v-for="option in options" :key="option" :value="option">
        {{ t(`turn.${option}`) }}
      </option>
    </select>
    <small>{{ hint ?? t('turn.hint') }}</small>
  </label>
</template>

<style scoped>
.turn {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 6px;
  color: var(--muted);
  font-size: var(--font-m);
  font-weight: 600;
}

select {
  width: 100%;
  min-height: 46px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--card);
  padding: 10px 12px;
  color: var(--text);
  font: inherit;
  font-size: var(--font-l);
}

small {
  font-weight: 400;
}
</style>
