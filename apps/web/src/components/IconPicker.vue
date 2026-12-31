<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from './AppIcon.vue'
import { categoryLook, iconThemes } from './categoryLook'

const selected = defineModel<string>({ required: true })
const { t } = useI18n()
const list = ref<HTMLElement | null>(null)

// The chosen icon may be far down the list; scroll the list only, not the sheet.
// The default stays at the top, so a new category starts with the first themes.
onMounted(() => {
  const tile = list.value?.querySelector<HTMLElement>('input:checked')?.parentElement
  if (list.value && tile && selected.value !== 'more')
    list.value.scrollTop = tile.offsetTop - list.value.clientHeight / 2
})
</script>

<template>
  <div class="picker">
    <span id="category-icon" class="title">{{ t('categories.icon') }}</span>
    <div ref="list" class="list" role="radiogroup" aria-labelledby="category-icon">
      <fieldset v-for="(icons, theme) in iconThemes" :key="theme">
        <legend>{{ t(`categories.themes.${theme}`) }}</legend>
        <label v-for="(_, icon) in icons" :key="icon" :class="['tile', categoryLook(icon).tone]">
          <input
            v-model="selected"
            type="radio"
            name="category-icon"
            :value="icon"
            :aria-label="t(`categories.icons.${icon}`)"
          />
          <AppIcon :name="categoryLook(icon).name" />
        </label>
      </fieldset>
    </div>
  </div>
</template>

<style scoped src="./categoryTones.css"></style>
<style scoped>
.picker {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.title {
  color: var(--muted);
  font-size: var(--font-m);
  font-weight: 600;
}

.list {
  position: relative;
  max-height: min(340px, 38dvh);
  overflow-y: auto;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  padding: 4px 10px 10px;
}

fieldset {
  display: grid;
  grid-template-columns: repeat(6, 1fr);
  gap: 8px;
  margin: 0;
  border: 0;
  padding: 0;
}

legend {
  padding: 8px 0 6px;
  color: var(--muted);
  font-size: var(--font-s);
  font-weight: 700;
}

.tile {
  position: relative;
  display: grid;
  height: 44px;
  place-items: center;
  border-radius: var(--radius-control);
}

input {
  position: absolute;
  inset: 0;
  width: 100%;
  height: 100%;
  margin: 0;
  opacity: 0;
}

.tile:has(input:checked) {
  box-shadow: 0 0 0 2px var(--brand);
}

.tile:has(input:focus-visible) {
  outline: 2px solid var(--text);
  outline-offset: 2px;
}
</style>
