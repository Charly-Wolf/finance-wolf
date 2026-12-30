<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import AppIcon from './AppIcon.vue'
import type { Screen } from './screen'

defineProps<{ modelValue: Screen }>()
const emit = defineEmits<{ 'update:modelValue': [Screen] }>()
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
    <button
      class="quick-add-fab"
      type="button"
      data-testid="screen-quick-add"
      :aria-label="t('navigation.quickAdd')"
      :aria-pressed="modelValue === 'quick-add'"
      @click="emit('update:modelValue', 'quick-add')"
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
  background: rgb(255 255 255 / 80%);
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
  border-radius: 12px;
  color: #5b6270;
  background: transparent;
  font-size: 11px;
  font-weight: 600;
}

.bottom-nav button[aria-pressed='true'] {
  color: var(--area);
  background: var(--area-soft);
}

.bottom-nav .quick-add-fab,
.bottom-nav .quick-add-fab[aria-pressed='true'] {
  width: 54px;
  height: 54px;
  flex: none;
  margin: -26px 6px 0;
  border-radius: 18px;
  color: #fff;
  background: var(--brand);
  box-shadow: 0 6px 16px rgb(13 122 105 / 35%);
}

.quick-add-fab :deep(.icon) {
  width: 26px;
  height: 26px;
}
</style>
