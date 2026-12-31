<script setup lang="ts">
import {
  bankDifference,
  isOldBankCheck,
  type BankCheckDays,
  todayInBuenosAires,
  type Currency,
  type LastBankCheck,
} from '@finance-wolf/shared'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import { daysUntil, numericDate } from '../../lib/dates'
import { formatMoney } from '../../lib/money'

const props = defineProps<{
  label: string
  minor: number
  currency: Currency
  person?: 'C' | 'D' | undefined
  /** The last check; null when there is none, undefined when it could not be read. */
  check: LastBankCheck | null | undefined
  verifyLabel: string
  /** How long a match stays good, from the settings. */
  freshDays: BankCheckDays
}>()
const emit = defineEmits<{ verify: [] }>()
const { t } = useI18n()

const status = computed(() => {
  const { check } = props
  if (check === undefined)
    return { icon: 'alert' as const, tone: 'muted', text: t('bankCheck.unknown') }
  if (check === null) return { icon: 'clock' as const, tone: 'muted', text: t('bankCheck.never') }
  const date = numericDate(check.date)
  const difference = bankDifference(check)
  if (difference === 0) {
    const days = daysUntil(todayInBuenosAires(), check.date)
    if (isOldBankCheck(days, props.freshDays)) {
      return { icon: 'clock' as const, tone: 'muted', text: t('bankCheck.old', { date, days }) }
    }
    return { icon: 'check' as const, tone: 'ok', text: t('bankCheck.matches', { date }) }
  }
  return {
    icon: 'alert' as const,
    tone: 'warn',
    text: t(difference < 0 ? 'bankCheck.less' : 'bankCheck.more', {
      date,
      amount: formatMoney(Math.abs(difference), props.currency),
    }),
    matchedOn: check.matchedOn && t('bankCheck.matchedOn', { date: numericDate(check.matchedOn) }),
  }
})
</script>

<template>
  <div class="bank-row">
    <div class="figures">
      <span class="label">{{ label }}</span>
      <strong :class="person && `person-${person.toLowerCase()}`">
        {{ formatMoney(minor, currency) }}
      </strong>
      <p :class="['status', status.tone]">
        <AppIcon :name="status.icon" />
        <span>
          {{ status.text }}
          <span v-if="status.matchedOn" class="matched">{{ status.matchedOn }}</span>
        </span>
      </p>
    </div>
    <button type="button" :aria-label="verifyLabel" @click="emit('verify')">
      {{ t('bankCheck.verify') }}
    </button>
  </div>
</template>

<style scoped>
.bank-row {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  border-bottom: 1px solid var(--line);
  padding: 10px 0;
  font-size: var(--font-m);
}

.bank-row:last-child {
  border-bottom: 0;
}

.figures {
  display: flex;
  min-width: 0;
  flex-direction: column;
}

strong {
  font-size: var(--font-l);
}

.person-c {
  color: var(--carlos);
}

.person-d {
  color: var(--dani);
}

.status {
  display: flex;
  align-items: flex-start;
  gap: 5px;
  margin: 3px 0 0;
  font-size: var(--font-s);
}

.status :deep(.icon) {
  width: 13px;
  height: 13px;
  flex: none;
  margin-top: 1px;
}

.matched {
  display: block;
}

.ok {
  color: var(--ok);
}

.warn {
  color: var(--warn);
}

.muted {
  color: var(--muted);
}

button {
  flex: none;
  min-height: 44px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--card);
  padding: 8px 12px;
  color: var(--text);
  font: inherit;
  font-weight: 600;
  cursor: pointer;
}
</style>
