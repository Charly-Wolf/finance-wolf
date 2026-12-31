<script setup lang="ts">
import AppIcon from './AppIcon.vue'

defineProps<{
  title: string
  /** Given, a mark with this text says that something inside needs attention. */
  warning?: string | undefined
}>()
</script>

<template>
  <details class="fold">
    <summary>
      <span>{{ title }}</span>
      <span v-if="warning" class="warning" role="img" :aria-label="warning">
        <AppIcon name="alert" />
      </span>
      <AppIcon name="chevron" class="arrow" />
    </summary>
    <slot />
  </details>
</template>

<style scoped>
summary {
  display: flex;
  min-height: 44px;
  align-items: center;
  gap: 8px;
  margin: -6px 0;
  font-size: var(--font-l);
  font-weight: 600;
  cursor: pointer;
  list-style: none;
}

summary::-webkit-details-marker {
  display: none;
}

.fold[open] > summary {
  margin-bottom: 6px;
}

.icon {
  width: 16px;
  height: 16px;
}

.warning {
  display: flex;
  color: var(--warn);
}

.arrow {
  flex: none;
  margin-left: auto;
  color: var(--muted);
  transform: rotate(90deg);
}

.fold[open] > summary .arrow {
  transform: rotate(-90deg);
}
</style>
