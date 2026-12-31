<script setup lang="ts">
import type { ObligationListItem } from '@finance-wolf/shared'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import { daysUntil, todayInBuenosAires } from '../../lib/dates'
import { obligationIcon } from '../../lib/obligationIcon'
import { dueLabel, moneyLabel } from './labels'

const props = defineProps<{ item: ObligationListItem }>()
const emit = defineEmits<{ open: [event: Event]; skip: [] }>()
const { t } = useI18n()

function isResolved(): boolean {
  return props.item.status === 'paid' || props.item.status === 'skipped'
}

function statusLabel(item: ObligationListItem): string {
  if (item.status !== 'due-soon') return t(`obligations.status.${item.status}`)
  const days = daysUntil(item.dueDate, todayInBuenosAires())
  if (days <= 0) return t('obligations.dueToday')
  if (days === 1) return t('obligations.dueTomorrow')
  return t('obligations.dueInDays', { days })
}
</script>

<template>
  <li>
    <component
      :is="isResolved() ? 'div' : 'button'"
      :type="isResolved() ? undefined : 'button'"
      class="obligation"
      :data-testid="`open-obligation-${item.id}`"
      @click="!isResolved() && emit('open', $event)"
    >
      <span :class="['icon-tile', obligationIcon(item.label)]">
        <AppIcon :name="obligationIcon(item.label)" />
      </span>
      <span class="obligation__main">
        <strong>{{ item.label }}</strong>
        <small
          >{{ dueLabel(t, item) }} · {{ moneyLabel(t, item.expectedMinor, item.currency) }}</small
        >
      </span>
      <span :class="['pill', item.status]">
        <AppIcon v-if="item.status === 'paid'" name="check" />
        {{ statusLabel(item) }}
      </span>
    </component>
    <button
      v-if="item.status !== 'paid'"
      type="button"
      class="skip"
      :data-testid="`skip-obligation-${item.id}`"
      @click="emit('skip')"
    >
      {{ item.status === 'skipped' ? t('obligations.undoSkip') : t('obligations.skip') }}
    </button>
  </li>
</template>

<style scoped src="./obligations.css"></style>
<style scoped src="../../components/categoryTones.css"></style>

<style scoped>
li {
  padding: 4px 0;
}

li + li {
  border-top: 1px solid var(--line);
}

.obligation {
  display: flex;
  width: 100%;
  justify-content: flex-start;
  gap: 12px;
  border: 0;
  background: transparent;
  padding: 7px 0;
  text-align: left;
}

div.obligation {
  cursor: default;
}

.obligation__main {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  overflow-wrap: anywhere;
}

.obligation__main strong {
  font-size: var(--font-l);
}

.obligation small {
  color: var(--muted);
  font-size: var(--font-m);
  font-weight: 400;
  font-variant-numeric: tabular-nums;
}

.pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border-radius: var(--radius-pill);
  padding: 4px 9px;
  font-size: var(--font-s);
  white-space: nowrap;
}

.pill :deep(.icon) {
  width: 15px;
  height: 15px;
}

.paid {
  background: var(--ok-soft);
  color: var(--ok);
}

.overdue {
  background: var(--bad-soft);
  color: var(--bad-text);
}

.due-soon {
  background: var(--warn-soft);
  color: var(--warn-text);
}

.open,
.skipped {
  background: var(--neutral-soft);
  color: var(--muted);
}

.skip {
  display: flex;
  min-height: 28px;
  margin-left: auto;
  border: 0;
  background: transparent;
  padding: 4px 0;
  color: var(--muted);
  font-size: var(--font-s);
}
</style>
