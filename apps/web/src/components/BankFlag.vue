<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { numericDate } from '../lib/dates'
import AppIcon from './AppIcon.vue'

/** Under a figure whose last bank check, on `date`, did not match. */
defineProps<{ date: string }>()
const { t } = useI18n()
</script>

<template>
  <small class="flag" data-testid="bank-flag">
    <AppIcon name="alert" />{{ t('bankCheck.flag', { date: numericDate(date).slice(0, 5) }) }}
  </small>
</template>

<style scoped>
.flag {
  display: flex;
  align-items: center;
  gap: 5px;
  margin-top: 4px;
  color: var(--warn-text);
  font-size: var(--font-s);
  font-weight: 600;
}

.icon {
  width: 13px;
  height: 13px;
  flex: none;
}
</style>
