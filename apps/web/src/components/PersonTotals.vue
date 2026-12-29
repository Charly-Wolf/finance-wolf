<script setup lang="ts">
import type { Currency, Person } from '@finance-wolf/shared'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatMoney } from '../lib/money'
import type { personAmounts } from '../lib/personAmounts'

const props = defineProps<{ person: Person; amounts: ReturnType<typeof personAmounts> }>()
const { t } = useI18n()

const totals = computed(() => {
  const { ars, usd, eur } = props.amounts
  const shown: [Currency, number][] = [
    ['ARS', ars],
    ['USD', usd],
  ]
  if (eur !== 0) shown.push(['EUR', eur])
  return shown
})
</script>

<template>
  <div :class="['totals', `person-${person.toLowerCase()}`]">
    <div v-for="[currency, minor] in totals" :key="currency" class="total">
      <span>{{ t(`totals.${currency}`) }}</span>
      <strong>{{ formatMoney(minor, currency) }}</strong>
    </div>
  </div>
</template>

<style scoped>
.totals {
  display: flex;
  flex-wrap: wrap;
  gap: 6px 16px;
  margin-top: 4px;
  font-variant-numeric: tabular-nums;
}

/* Two to a row; an amount too wide for half of it takes its own. */
.total {
  display: flex;
  min-width: calc(50% - 8px);
  flex: 1 0 auto;
  flex-direction: column;
}

span {
  color: var(--muted);
  font-size: 11.5px;
}

strong {
  font-size: 22px;
  letter-spacing: -0.02em;
  white-space: nowrap;
}

.person-c strong {
  color: var(--carlos);
}

.person-d strong {
  color: var(--dani);
}
</style>
