<script setup lang="ts">
import { computed } from 'vue'

/** An amount as written, or several in one line. */
const props = defineProps<{ text: string }>()
const parts = computed(() => props.text.split(/(US\$)/).filter(Boolean))
</script>

<template>
  <span
    ><span v-for="(part, index) in parts" :key="index" :class="{ usd: part === 'US$' }">{{
      part
    }}</span></span
  >
</template>

<style scoped>
/* A soft tint, so dollars stand out in a column of pesos. */
.usd {
  border-radius: 6px;
  background: var(--brand-soft);
  padding: 1px 4px;
  color: var(--text);
  font-size: 0.85em;
}
</style>
