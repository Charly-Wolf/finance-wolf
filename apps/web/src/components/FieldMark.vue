<script lang="ts">
/** What a message gave for a field, or what it left to be filled. */
export type Mark = { from?: string | undefined; need?: string | undefined }
</script>

<script setup lang="ts">
defineProps<{ mark: Mark | undefined }>()
</script>

<template>
  <span v-if="mark?.from" class="from">✦ {{ mark.from }}</span>
  <span v-if="mark?.need" class="need">{{ mark.need }}</span>
</template>

<style scoped>
.from {
  margin-left: 4px;
  color: var(--logo-violet);
  font-size: var(--font-s);
}

.need {
  display: block;
  margin: 4px 0;
  border: 1px solid var(--warn);
  border-radius: var(--radius-control);
  background: var(--warn-soft);
  padding: 6px 10px;
  color: var(--warn-text);
  font-size: var(--font-s);
  text-align: left;
}
</style>
