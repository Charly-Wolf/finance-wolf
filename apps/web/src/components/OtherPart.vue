<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { useViewer } from '../composables/useViewer'
import { formatMoney } from '../lib/money'
import type { FailedChecks } from '../lib/failedChecks'
import type { PersonPart, personParts } from '../lib/personAmounts'
import BalanceSum from './BalanceSum.vue'
import BankFlag from './BankFlag.vue'
import FoldSection from './FoldSection.vue'

/** The other one's part of the pesos and their dollars, folded until they are asked for. */
const props = defineProps<{
  parts: ReturnType<typeof personParts>
  detail?: boolean
  failed: FailedChecks
}>()
const { t } = useI18n()
const { other, otherName } = useViewer()

const rows = computed(() => [...props.parts.foreign, props.parts.ars])

/** The common pesos belong to both, so their failed check is also about this part. */
function failedOn({ currency }: PersonPart): string | undefined {
  if (currency === 'ARS') return props.failed.P
  return currency === 'USD' ? props.failed[other.value] : undefined
}

const warning = computed(() => (rows.value.some(failedOn) ? t('balances.bankDiffers') : undefined))

function label({ currency }: PersonPart): string {
  if (currency === 'ARS') return t('balances.theirPesos')
  return t(`balances.their.${currency}.${other.value}`)
}
</script>

<template>
  <FoldSection :title="t('balances.theirs', { name: otherName })" :warning="warning">
    <div
      v-for="part in rows"
      :key="part.currency"
      :class="['part', `person-${other.toLowerCase()}`]"
    >
      <!-- Daniela holds these: they are in her accounts and are not hers. -->
      <p :class="{ kept: other === 'C' && part.currency === 'USD' }">
        <span>{{ label(part) }}</span>
        <strong>{{ formatMoney(part.minor, part.currency) }}</strong>
      </p>
      <BankFlag v-if="failedOn(part)" :date="failedOn(part)!" />
      <BalanceSum v-if="detail" :part="part" />
    </div>
  </FoldSection>
</template>

<style scoped>
.part {
  color: var(--muted);
  font-variant-numeric: tabular-nums;
}

.part + .part {
  border-top: 1px solid var(--line);
  margin-top: 10px;
  padding-top: 10px;
}

p {
  display: flex;
  align-items: baseline;
  justify-content: space-between;
  gap: 10px;
  margin: 0;
  font-size: var(--font-m);
}

strong {
  font-size: var(--font-xl);
  letter-spacing: -0.02em;
  white-space: nowrap;
}

.person-c strong {
  color: var(--carlos);
}

.person-d strong {
  color: var(--dani);
}

.kept,
.kept strong {
  color: var(--bad);
}
</style>
