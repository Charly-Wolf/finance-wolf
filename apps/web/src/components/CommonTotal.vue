<script setup lang="ts">
import { useI18n } from 'vue-i18n'
import { useHiddenCard } from '../composables/useHiddenCard'
import { formatMoney, maskedMoney } from '../lib/money'
import type { PersonPart } from '../lib/personAmounts'
import AppIcon from './AppIcon.vue'
import BalanceSum from './BalanceSum.vue'
import BankFlag from './BankFlag.vue'
import EyeButton from './EyeButton.vue'

/** The pesos of the common account and, smaller, the viewer's part of them. */
defineProps<{
  minor: number
  part: PersonPart
  /** The day the pesos did not match the bank. */
  failedOn?: string | undefined
}>()
const { t } = useI18n()
const { hidden, toggle } = useHiddenCard('pesos')
</script>

<template>
  <div class="common" data-testid="common-total">
    <EyeButton
      :hidden="hidden"
      :label="t(hidden ? 'balances.showPesos' : 'balances.hidePesos')"
      data-testid="hide-pesos"
      @toggle="toggle"
    />
    <div :class="{ veiled: hidden }">
      <h2><AppIcon name="wallet" />{{ t('balances.common') }}</h2>
      <strong class="total">{{ hidden ? maskedMoney('ARS') : formatMoney(minor, 'ARS') }}</strong>
      <BankFlag v-if="failedOn" :date="failedOn" class="flag" />
      <details class="part">
        <summary data-testid="my-part">
          <span>{{ t('balances.myPart') }}</span>
          <AppIcon v-if="failedOn" name="alert" />
          <b>{{ hidden ? maskedMoney('ARS') : formatMoney(part.minor, 'ARS') }}</b>
          <AppIcon name="chevron" class="arrow" />
        </summary>
        <BalanceSum :part="part" :hidden="hidden" />
      </details>
    </div>
  </div>
</template>

<style scoped>
/* The one filled surface, so the common money does not read as a third person. */
.common {
  position: relative;
  border-radius: var(--radius);
  padding: 16px;
  color: var(--on-fill);
  background: linear-gradient(135deg, var(--brand), #095a4e);
  box-shadow: 0 8px 20px rgb(13 122 105 / 24%);
  font-variant-numeric: tabular-nums;
}

.veiled {
  filter: blur(6px);
  user-select: none;
}

h2 {
  padding-right: 36px;
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0 0 8px;
  font-size: 13px;
  font-weight: 600;
}

.icon {
  width: 16px;
  height: 16px;
  flex: none;
}

.total {
  display: block;
  font-size: 28px;
  letter-spacing: -0.02em;
  overflow-wrap: anywhere;
}

.common .flag {
  color: inherit;
}

.part {
  margin: 10px 0 0;
  border-top: 1px solid rgb(255 255 255 / 25%);
  font-size: 13px;
}

summary {
  display: flex;
  align-items: center;
  gap: 8px;
  min-height: 44px;
  cursor: pointer;
  list-style: none;
}

summary::-webkit-details-marker {
  display: none;
}

/* The row to tap is tall already. */
details:not([open]) {
  margin-bottom: -12px;
}

b {
  margin-left: auto;
  font-size: 19px;
  letter-spacing: -0.02em;
  white-space: nowrap;
}

.arrow {
  transform: rotate(90deg);
}

details[open] .arrow {
  transform: rotate(-90deg);
}
</style>
