<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import AppIcon from './AppIcon.vue'
import type { Screen } from './screen'

defineProps<{ modelValue: Screen }>()
const emit = defineEmits<{ 'update:modelValue': [Screen]; close: [] }>()
const { t } = useI18n()
</script>

<template>
  <nav class="bottom-nav" data-testid="bottom-navigation" :aria-label="t('navigation.label')">
    <button
      type="button"
      data-testid="screen-pulse"
      :aria-pressed="modelValue === 'pulse'"
      @click="emit('update:modelValue', 'pulse')"
    >
      <AppIcon name="home" />
      <span>{{ t('navigation.pulse') }}</span>
    </button>
    <button
      type="button"
      data-testid="screen-balances"
      :aria-pressed="modelValue === 'balances'"
      @click="emit('update:modelValue', 'balances')"
    >
      <AppIcon name="wallet" />
      <span>{{ t('navigation.balances') }}</span>
    </button>
    <!-- While a new movement is open, the add button closes it. -->
    <button
      :class="['quick-add-fab', { closing: modelValue === 'quick-add' }]"
      type="button"
      data-testid="screen-quick-add"
      :aria-label="t(modelValue === 'quick-add' ? 'entry.close' : 'navigation.quickAdd')"
      @click="modelValue === 'quick-add' ? emit('close') : emit('update:modelValue', 'quick-add')"
    >
      <AppIcon name="plus" />
    </button>
    <button
      type="button"
      data-testid="screen-history"
      :aria-pressed="modelValue === 'history'"
      @click="emit('update:modelValue', 'history')"
    >
      <AppIcon name="list" />
      <span>{{ t('navigation.history') }}</span>
    </button>
    <button
      class="area-bills"
      type="button"
      data-testid="screen-obligations"
      :aria-pressed="modelValue === 'obligations'"
      @click="emit('update:modelValue', 'obligations')"
    >
      <AppIcon name="file" />
      <span>{{ t('navigation.obligations') }}</span>
    </button>
  </nav>
</template>

<style scoped>
.bottom-nav {
  position: absolute;
  z-index: 5;
  right: 0;
  bottom: 0;
  left: 0;
  display: flex;
  height: calc(76px + env(safe-area-inset-bottom));
  align-items: center;
  justify-content: space-around;
  gap: 2px;
  padding: 0 6px env(safe-area-inset-bottom);
  border-top: 1px solid var(--line);
  -webkit-backdrop-filter: blur(14px);
  background: color-mix(in srgb, var(--card) 80%, transparent);
  backdrop-filter: blur(14px);
}

.bottom-nav button {
  display: flex;
  min-height: 52px;
  flex: 1;
  align-items: center;
  justify-content: center;
  flex-direction: column;
  gap: 3px;
  border: 0;
  border-radius: var(--radius-control);
  color: var(--muted);
  background: transparent;
  font-size: var(--font-xs);
  font-weight: 600;
}

.bottom-nav button[aria-pressed='true'] {
  color: var(--area);
  background: var(--area-soft);
}

.bottom-nav .quick-add-fab {
  position: relative;
  width: 54px;
  height: 54px;
  flex: none;
  margin: -26px 6px 0;
  border-radius: var(--radius);
  color: var(--on-fill);
  background: var(--brand);
  box-shadow: 0 6px 16px color-mix(in srgb, var(--brand) 35%, transparent);
  transition:
    background-color 0.3s,
    box-shadow 0.3s;
}

.quick-add-fab :deep(.icon) {
  width: 26px;
  height: 26px;
  transition: transform 0.45s cubic-bezier(0.34, 1.56, 0.64, 1);
}

/* The plus turns into an ×, no longer green. */
.bottom-nav .quick-add-fab.closing {
  background: var(--text);
  box-shadow: 0 6px 16px color-mix(in srgb, var(--text) 30%, transparent);
  animation: fab-morph 0.45s ease-out;
}

.quick-add-fab.closing :deep(.icon) {
  transform: rotate(135deg);
}

/* A ring that leaves the button once, as it changes. */
.quick-add-fab.closing::after {
  position: absolute;
  border: 2px solid var(--brand);
  border-radius: inherit;
  content: '';
  inset: 0;
  opacity: 0;
  pointer-events: none;
  animation: fab-ring 0.55s ease-out;
}

@keyframes fab-morph {
  35% {
    border-radius: 50%;
    transform: scale(0.86);
  }

  70% {
    transform: scale(1.08);
  }
}

@keyframes fab-ring {
  from {
    opacity: 0.7;
    transform: scale(1);
  }

  to {
    opacity: 0;
    transform: scale(1.6);
  }
}

@media (prefers-reduced-motion: reduce) {
  .bottom-nav .quick-add-fab,
  .bottom-nav .quick-add-fab.closing,
  .bottom-nav .quick-add-fab::after,
  .quick-add-fab :deep(.icon) {
    animation: none;
    transition: none;
  }
}
</style>
