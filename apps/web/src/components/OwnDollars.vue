<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useHiddenCard } from '../composables/useHiddenCard'
import { useViewer } from '../composables/useViewer'
import { formatMoney, maskedMoney } from '../lib/money'
import type { PersonPart } from '../lib/personAmounts'
import AppIcon from './AppIcon.vue'
import BalanceSum from './BalanceSum.vue'
import BankFlag from './BankFlag.vue'
import EyeButton from './EyeButton.vue'

/** The viewer's dollars, in their colour, and their euros when there are any. */
defineProps<{
  parts: readonly PersonPart[]
  detail?: boolean
  /** The day the dollars did not match the bank. */
  failedOn?: string | undefined
}>()
const { t } = useI18n()
const { me } = useViewer()
const { hidden, toggle } = useHiddenCard('dollars')
</script>

<template>
  <div :class="['dollars', `person-${me.toLowerCase()}`]">
    <EyeButton
      :hidden="hidden"
      :label="t(hidden ? 'balances.showDollars' : 'balances.hideDollars')"
      class="corner"
      data-testid="hide-dollars"
      @toggle="toggle"
    />
    <div :class="['content', { veiled: hidden }]">
      <template v-for="part in parts" :key="part.currency">
        <h2>
          <AppIcon :name="part.currency === 'USD' ? 'dollar' : 'wallet'" />
          {{ t(`balances.own.${part.currency}`) }}
        </h2>
        <strong>{{
          hidden ? maskedMoney(part.currency) : formatMoney(part.minor, part.currency)
        }}</strong>
        <small v-if="part.currency === 'USD'">{{ t(`balances.whereDollars.${me}`) }}</small>
        <BalanceSum v-if="detail" :part="part" :hidden="hidden" class="lines" />
        <BankFlag v-if="failedOn && part.currency === 'USD'" :date="failedOn" />
      </template>
    </div>
  </div>
</template>

<style scoped>
.dollars {
  position: relative;
  border: 1px solid;
  border-radius: var(--radius);
  padding: 16px;
  font-variant-numeric: tabular-nums;
}

.content {
  display: flex;
  flex-direction: column;
}

.corner {
  color: var(--muted);
}

.veiled {
  filter: blur(6px);
  user-select: none;
}

h2 {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 8px;
  padding-right: 36px;
  color: var(--text);
  font-size: var(--font-m);
  font-weight: 600;
}

h2 .icon {
  width: 16px;
  height: 16px;
  flex: none;
}

/* As big as the common pesos. */
strong {
  font-size: var(--font-figure);
  letter-spacing: -0.02em;
}

strong ~ h2 {
  margin-top: 10px;
}

small:not(.flag),
.lines {
  color: var(--muted);
}

small:not(.flag) {
  font-size: var(--font-s);
}

.person-c {
  border-color: color-mix(in srgb, var(--carlos) 22%, var(--carlos-soft));
  background: var(--carlos-soft);
}

.person-d {
  border-color: color-mix(in srgb, var(--dani) 22%, var(--dani-soft));
  background: var(--dani-soft);
}

.person-c strong {
  color: var(--carlos);
}

.person-d strong {
  color: var(--dani);
}
</style>
