<script setup lang="ts">
import AppIcon from './AppIcon.vue'
</script>

<template>
  <p class="effect" aria-live="polite"><AppIcon name="repeat" /><slot /></p>
</template>

<style scoped>
.effect {
  display: flex;
  align-items: center;
  gap: 10px;
  margin: 0;
  border: 1px dashed #d5d9e0;
  border-radius: 14px;
  background: #f7f8fa;
  padding: 12px 13px;
  font-size: 13.5px;
  font-weight: 600;
}

.effect :deep(.icon) {
  color: var(--warn);
}
</style>
