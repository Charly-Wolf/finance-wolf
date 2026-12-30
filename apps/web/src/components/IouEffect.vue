<script setup lang="ts">
import AppIcon from './AppIcon.vue'

withDefaults(defineProps<{ icon?: 'repeat' | 'scale' }>(), { icon: 'repeat' })
</script>

<template>
  <p :class="['effect', icon]" aria-live="polite"><AppIcon :name="icon" /><slot /></p>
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

.effect.repeat :deep(.icon) {
  color: var(--warn);
}
</style>
