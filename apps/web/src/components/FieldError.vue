<script setup lang="ts">
// The message under a field; the field points at it with `aria-describedby`.
defineProps<{ id: string; message?: string | undefined }>()
</script>

<template>
  <p v-if="message" :id="id" class="field-error">{{ message }}</p>
</template>
