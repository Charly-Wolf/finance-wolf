<script setup lang="ts">
import type { Currency } from '@finance-wolf/shared'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { formatMoney } from '../lib/money'
import type { commonAmounts } from '../lib/personAmounts'
import AppIcon from './AppIcon.vue'

const props = defineProps<{ amounts: ReturnType<typeof commonAmounts> }>()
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
  <div class="common" data-testid="common-total">
    <h2><AppIcon name="wallet" />{{ t('balances.common') }}</h2>
    <dl>
      <div v-for="[currency, minor] in totals" :key="currency">
        <dt>{{ t(`totals.${currency}`) }}</dt>
        <dd>{{ formatMoney(minor, currency) }}</dd>
      </div>
    </dl>
  </div>
</template>

<style scoped>
/* The one filled surface, so the common money does not read as a third person. */
.common {
  border-radius: var(--radius);
  padding: 16px;
  color: #fff;
  background: linear-gradient(135deg, var(--brand), #095a4e);
  box-shadow: 0 8px 20px rgb(13 122 105 / 24%);
}

h2 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 8px;
  font-size: 13px;
  font-weight: 600;
}

h2 :deep(.icon) {
  width: 16px;
  height: 16px;
}

dl {
  display: flex;
  flex-direction: column;
  gap: 2px;
  margin: 0;
  font-variant-numeric: tabular-nums;
}

/* An amount too wide for the row of its label goes under it. */
dl > div {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 0 12px;
}

dt {
  color: rgb(255 255 255 / 92%);
  font-size: 11.5px;
}

dd {
  margin: 0 0 0 auto;
  font-size: 26px;
  font-weight: 700;
  letter-spacing: -0.02em;
  white-space: nowrap;
}
</style>
