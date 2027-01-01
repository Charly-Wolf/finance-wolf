<script setup lang="ts">
import FieldMark, { type Mark } from './FieldMark.vue'

defineProps<{
  /** Small round choices that wrap, instead of two columns. */
  chips?: boolean | undefined
  legend: string
  name: string
  mark?: Mark | undefined
  options: { id: string; label: string; detail?: string | undefined }[]
}>()
const selected = defineModel<string>({ required: true })
</script>

<template>
  <fieldset :class="{ chips }">
    <legend>{{ legend }}<FieldMark :mark="mark" /></legend>
    <label v-for="option in options" :key="option.id" class="option">
      <input v-model="selected" type="radio" :name="name" :value="option.id" />
      <span>{{ option.label }}</span>
      <small v-if="option.detail">{{ option.detail }}</small>
    </label>
  </fieldset>
</template>

<style scoped>
fieldset {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  min-width: 0;
  margin: 0;
  border: 0;
  padding: 0;
}

legend {
  margin-bottom: 6px;
  padding: 0;
  color: var(--muted);
  font-size: var(--font-m);
  font-weight: 600;
}

.option {
  position: relative;
  display: flex;
  min-width: 0;
  min-height: 44px;
  flex-direction: column;
  justify-content: center;
  gap: 2px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--card);
  padding: 10px 11px;
  color: var(--text);
  font-size: var(--font-m);
  font-weight: 600;
  overflow-wrap: anywhere;
  cursor: pointer;
}

.option small {
  color: var(--muted);
  font-weight: 500;
}

.option input {
  position: absolute;
  inset: 0;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}

.option:has(input:checked) {
  border-color: var(--brand);
  background: var(--brand-soft);
  box-shadow: inset 0 0 0 1px var(--brand);
}

.option:has(input:focus-visible) {
  outline: 2px solid var(--brand);
  outline-offset: 2px;
}

fieldset.chips {
  display: flex;
  flex-wrap: wrap;
}

.chips .option {
  border-radius: var(--radius-pill);
  padding: 7px 13px;
}
</style>
