<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import AppIcon from './AppIcon.vue'

const { t } = useI18n()
</script>

<template>
  <div class="soon" data-testid="coming-soon">
    <span><AppIcon name="clock" /></span>
    <strong>{{ t('comingSoon.title') }}</strong>
    <p class="muted">{{ t('comingSoon.bills') }}</p>
  </div>
</template>

<style scoped>
.soon {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 8px;
  padding: 12px 8px;
  text-align: center;
}

.soon > span {
  display: grid;
  width: 40px;
  height: 40px;
  place-items: center;
  border-radius: var(--radius-control);
  color: var(--on-fill);
  background: var(--area);
}

.soon p {
  margin: 0;
  font-size: var(--font-m);
}
</style>
