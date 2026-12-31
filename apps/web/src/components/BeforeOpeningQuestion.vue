<script setup lang="ts">
import type { BeforeOpening } from '@finance-wolf/shared'
import { useI18n } from 'vue-i18n'
import { fullDate } from '../lib/dates'
import FieldError from './FieldError.vue'

const props = defineProps<{
  openingDate: string
  /** The date of what is being entered. */
  date: string
  /** Saving was tried without an answer. */
  missing?: boolean
}>()
const answer = defineModel<BeforeOpening | undefined>()
const { t } = useI18n()
const options = ['included', 'forgotten'] as const
const unanswered = () => props.missing && !answer.value
</script>

<template>
  <fieldset
    class="before"
    data-testid="before-opening"
    :data-invalid="unanswered() || undefined"
    :aria-describedby="unanswered() ? 'before-opening-error' : undefined"
    :tabindex="unanswered() ? -1 : undefined"
  >
    <legend>
      {{
        t(date === openingDate ? 'beforeOpening.sameDay' : 'beforeOpening.question', {
          date: fullDate(openingDate),
        })
      }}
    </legend>
    <div class="options">
      <button
        v-for="option in options"
        :key="option"
        type="button"
        :data-testid="`before-opening-${option}`"
        :class="{ selected: answer === option }"
        :aria-pressed="answer === option"
        @click="answer = option"
      >
        <strong>{{ t(`beforeOpening.${option}`) }}</strong>
        <small>{{ t(`beforeOpening.details.${option}`) }}</small>
      </button>
    </div>
    <FieldError
      id="before-opening-error"
      class="below"
      :message="unanswered() ? t('quickAdd.missing.before') : undefined"
    />
  </fieldset>
</template>

<style scoped>
.before {
  min-width: 0;
  margin: 0;
  border: 0;
  padding: 0;
}

.below {
  margin-top: 6px;
}

legend {
  margin-bottom: 6px;
  padding: 0;
  color: var(--muted);
  font-size: var(--font-m);
  font-weight: 600;
}

.options {
  display: grid;
  grid-template-columns: repeat(2, 1fr);
  gap: 8px;
}

button {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--card);
  padding: 10px 11px;
  color: var(--text);
  font: inherit;
  font-size: var(--font-m);
  text-align: left;
  cursor: pointer;
}

button.selected {
  border-color: var(--brand);
  background: var(--brand-soft);
  box-shadow: inset 0 0 0 1px var(--brand);
}

small {
  color: var(--muted);
  font-size: var(--font-s);
}
</style>
