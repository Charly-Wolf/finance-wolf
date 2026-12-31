<script setup lang="ts">
import type { BalancesResponse } from '@finance-wolf/shared'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import FoldSection from '../../components/FoldSection.vue'
import { useViewer } from '../../composables/useViewer'
import { shortDate } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import WhyBalance from './WhyBalance.vue'

const props = defineProps<{
  debt: BalancesResponse['iou'][number]
  /** The first card carries what is said once about all of them. */
  first: boolean
}>()
const emit = defineEmits<{ settle: [event: Event]; history: [] }>()
const { t } = useI18n()
const { otherName, fromMe } = useViewer()

// The same list until the debt changes, so the reasons are not read again on every render.
const reasons = computed(() => [props.debt])
const mine = computed(() => fromMe(props.debt.minor))
const sentence = computed(() =>
  t(mine.value > 0 ? 'balances.owesMe' : 'balances.iOwe', { name: otherName.value }),
)
const since = computed(() =>
  props.debt.since
    ? t('balances.since', { date: shortDate(props.debt.since) })
    : t('balances.sinceOpening'),
)
</script>

<template>
  <article class="card">
    <!-- Folded until asked for; with nothing owed there is nothing to unfold. -->
    <FoldSection v-if="debt.minor !== 0" :title="t(`balances.debtHeadings.${debt.currency}`)">
      <div class="owed">
        <div>
          <div
            :class="['sentence', mine > 0 ? 'up' : 'down']"
            :data-testid="first ? 'balance-main-sentence' : undefined"
          >
            {{ sentence }}
          </div>
          <strong :class="{ negative: mine < 0 }">
            {{ formatMoney(Math.abs(debt.minor), debt.currency) }}
          </strong>
          <small>{{ since }}</small>
        </div>
        <button
          type="button"
          class="primary"
          :aria-label="`${t('balances.settle')} (${debt.currency})`"
          :data-testid="`balance-settle-${debt.currency}`"
          @click="emit('settle', $event)"
        >
          {{ t('balances.settle') }}
        </button>
      </div>
      <small v-if="first">{{ t('balances.debtNote') }}</small>
      <WhyBalance :iou="reasons" @history="emit('history')" />
    </FoldSection>
    <template v-else>
      <h2>{{ t(`balances.debtHeadings.${debt.currency}`) }}</h2>
      <p class="even">{{ t('balances.settled') }}</p>
      <small v-if="first">{{ t('balances.debtNote') }}</small>
    </template>
  </article>
</template>

<style scoped src="./balances.css"></style>

<style scoped>
.card {
  margin-bottom: 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--card);
  padding: 16px;
  box-shadow: var(--shadow);
}

h2 {
  margin: 0 0 6px;
  color: var(--muted);
  font-size: var(--font-s);
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.owed {
  display: flex;
  flex-wrap: wrap;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.sentence {
  font-size: var(--font-m);
}

strong {
  display: block;
  color: var(--ok);
  font-size: var(--font-title);
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

strong.negative,
.down {
  color: var(--bad);
}

.up {
  color: var(--ok);
}

small {
  display: block;
  margin-top: 4px;
  color: var(--muted);
  font-size: var(--font-s);
}

button {
  min-height: 44px;
  border-radius: var(--radius-panel);
  padding: 10px 18px;
  font-size: var(--font-l);
  font-weight: 700;
}

.even {
  margin: 0;
  font-size: var(--font-xl);
}
</style>
