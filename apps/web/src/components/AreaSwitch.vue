<script setup lang="ts">
import { useI18n } from 'vue-i18n'

defineProps<{ modelValue: 'balances' | 'history' }>()
const emit = defineEmits<{ 'update:modelValue': ['balances' | 'history'] }>()
const { t } = useI18n()
</script>

<template>
  <nav class="area-switch area-money" :aria-label="t('areas.money.views')">
    <button
      type="button"
      data-testid="switch-balances"
      :aria-current="modelValue === 'balances' ? 'page' : undefined"
      @click="emit('update:modelValue', 'balances')"
    >
      {{ t('balances.heading') }}
    </button>
    <button
      type="button"
      data-testid="open-history"
      :aria-current="modelValue === 'history' ? 'page' : undefined"
      @click="emit('update:modelValue', 'history')"
    >
      {{ t('history.heading') }}
    </button>
  </nav>
</template>

<style scoped>
.area-switch {
  display: flex;
  width: min(100%, 560px);
  margin: 0 auto 12px;
  border-radius: 14px;
  background: var(--area-soft);
  padding: 4px;
}

button {
  min-height: 44px;
  flex: 1;
  border: 0;
  border-radius: 11px;
  color: var(--area);
  background: transparent;
  font-size: 14px;
  font-weight: 700;
}

button[aria-current='page'] {
  color: #fff;
  background: var(--area);
}
</style>
