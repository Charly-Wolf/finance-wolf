<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useViewer } from '../composables/useViewer'
import { formatMoney } from '../lib/money'
import type { PersonPart } from '../lib/personAmounts'
import AppIcon from './AppIcon.vue'
import BalanceSum from './BalanceSum.vue'
import BankFlag from './BankFlag.vue'

/** The viewer's dollars, in their colour, and their euros when there are any. */
defineProps<{
  parts: readonly PersonPart[]
  detail?: boolean
  /** The day the dollars did not match the bank. */
  failedOn?: string | undefined
}>()
const { t } = useI18n()
const { me } = useViewer()
</script>

<template>
  <div :class="['dollars', `person-${me.toLowerCase()}`]">
    <template v-for="part in parts" :key="part.currency">
      <h2>
        <AppIcon :name="part.currency === 'USD' ? 'dollar' : 'wallet'" />
        {{ t(`balances.own.${part.currency}`) }}
      </h2>
      <strong>{{ formatMoney(part.minor, part.currency) }}</strong>
      <small v-if="part.currency === 'USD'">{{ t(`balances.whereDollars.${me}`) }}</small>
      <BalanceSum v-if="detail" :part="part" class="lines" />
      <BankFlag v-if="failedOn && part.currency === 'USD'" :date="failedOn" />
    </template>
  </div>
</template>

<style scoped>
.dollars {
  display: flex;
  flex-direction: column;
  border: 1px solid;
  border-radius: var(--radius);
  padding: 16px;
  font-variant-numeric: tabular-nums;
}

h2 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 8px;
  color: var(--text);
  font-size: 13px;
  font-weight: 600;
}

.icon {
  width: 16px;
  height: 16px;
  flex: none;
}

/* As big as the common pesos. */
strong {
  font-size: 28px;
  letter-spacing: -0.02em;
}

strong ~ h2 {
  margin-top: 10px;
}

small:not(.flag),
.lines {
  color: #565d69;
}

small:not(.flag) {
  font-size: 11.5px;
}

.person-c {
  border-color: #c9d9fb;
  background: var(--carlos-soft);
}

.person-d {
  border-color: #e2cbfa;
  background: var(--dani-soft);
}

.person-c strong {
  color: var(--carlos);
}

.person-d strong {
  color: var(--dani);
}
</style>
