<script setup lang="ts">
import type { MonthCounts } from '@finance-wolf/shared'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'

const props = defineProps<{ counts: MonthCounts }>()
const { t } = useI18n()

const kinds = [
  ['expense', 'trendDown'],
  ['income', 'trendUp'],
  ['fx', 'usd-purchase'],
  ['other', 'more'],
] as const

const pills = computed(() =>
  kinds
    .map(([kind, icon]) => ({ kind, icon, count: props.counts[kind] }))
    .filter(({ count }) => count > 0),
)
</script>

<template>
  <span class="pills">
    <span
      v-for="{ kind, icon, count } in pills"
      :key="kind"
      :class="['pill', kind]"
      role="img"
      :aria-label="t(`history.monthCount.${kind}`, count)"
    >
      <AppIcon :name="icon" />
      {{ count }}
    </span>
  </span>
</template>

<style scoped>
.pills {
  display: flex;
  flex-wrap: wrap;
  gap: var(--space-xs);
}

.pill {
  display: inline-flex;
  align-items: center;
  gap: var(--space-xs);
  border-radius: var(--radius-pill);
  background: var(--card);
  padding: var(--space-xs) var(--space-s);
  font-size: var(--font-m);
  font-weight: 700;
}

.pill .icon {
  width: 14px;
  height: 14px;
}

.pill .drawing {
  width: 20px;
  height: 20px;
  margin: -3px 0;
}

.expense {
  background: var(--bad-soft);
  color: var(--bad-text);
}

.income {
  background: var(--ok);
  color: var(--on-fill);
}
</style>
