<script setup lang="ts">
import { computed } from 'vue'

/** An amount as written, or several in one line. */
const props = defineProps<{ text: string }>()
const marks: Record<string, string> = { US$: 'usd', AR$: 'ars' }
// Each amount is one part, so that its flag follows the figure.
const parts = computed(() =>
  props.text
    .split(/((?:US\$|AR\$)\s?[\d.,]*\d)/)
    .filter(Boolean)
    .map((text) => ({ text, mark: marks[text.slice(0, 3)] })),
)
</script>

<template>
  <span
    ><span v-for="(part, index) in parts" :key="index" :class="part.mark"
      >{{ part.text
      }}<svg v-if="part.mark === 'ars'" class="flag" viewBox="0 0 16 16" aria-hidden="true">
        <rect width="16" height="16" fill="#75b2e8" />
        <rect y="5" width="16" height="6" fill="#fff" />
        <circle cx="8" cy="8" r="2.1" fill="#fcbf1e" /></svg
      ><svg v-else-if="part.mark === 'usd'" class="flag" viewBox="0 0 16 16" aria-hidden="true">
        <rect width="16" height="16" fill="#fff" />
        <path d="M0 1.2h16M0 5.6h16M0 10.2h16M0 14.8h16" stroke="#e0364c" stroke-width="2.4" />
        <rect width="8.5" height="8" fill="#31418c" />
        <path
          d="M2.8 2.8h.01M5.8 2.8h.01M4.3 4.6h.01M2.8 6.4h.01M5.8 6.4h.01"
          stroke="#fff"
          stroke-width="1.3"
          stroke-linecap="round"
        /></svg></span
  ></span>
</template>

<style scoped>
.usd,
.ars {
  white-space: nowrap;
}

/* A round flag after each amount, to tell the currencies apart down a column. */
.flag {
  width: 16px;
  height: 16px;
  margin-left: 6px;
  vertical-align: -3px;
  border-radius: 50%;
  box-shadow: 0 0 0 1px rgb(0 0 0 / 12%);
}
</style>
