<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useViewer } from '../composables/useViewer'
import { formatMoney } from '../lib/money'
import type { PersonPart } from '../lib/personAmounts'
import BalanceSum from './BalanceSum.vue'

/** The viewer's dollars, and their euros when there are any. */
defineProps<{ parts: readonly PersonPart[]; detail?: boolean }>()
const { t } = useI18n()
const { me } = useViewer()
</script>

<template>
  <div :class="['dollars', `person-${me.toLowerCase()}`, { detail }]">
    <template v-for="part in parts" :key="part.currency">
      <h2>{{ t(`balances.own.${part.currency}`) }}</h2>
      <strong>{{ formatMoney(part.minor, part.currency) }}</strong>
      <small v-if="part.currency === 'USD'">{{ t(`balances.whereDollars.${me}`) }}</small>
      <BalanceSum v-if="detail" :part="part" class="lines" />
    </template>
  </div>
</template>

<style scoped>
.dollars {
  display: flex;
  flex-direction: column;
  font-variant-numeric: tabular-nums;
}

h2 {
  margin: 0 0 4px;
  color: var(--muted);
  font-size: 13px;
  font-weight: 500;
}

strong {
  font-size: 24px;
  letter-spacing: -0.02em;
}

/* On Saldos it is a card of its own, with the heading of the others. */
.detail h2 {
  font-size: 12px;
  font-weight: 700;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

strong ~ h2 {
  margin-top: 10px;
}

small,
.lines {
  color: var(--muted);
}

small {
  font-size: 11.5px;
}

.person-c strong {
  color: var(--carlos);
}

.person-d strong {
  color: var(--dani);
}
</style>
