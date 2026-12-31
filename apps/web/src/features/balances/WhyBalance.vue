<script setup lang="ts">
import type { BalancesResponse, ListedTransaction } from '@finance-wolf/shared'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import { useViewer } from '../../composables/useViewer'
import { useLoad } from '../../composables/useLoad'
import { fetchAccounts, fetchTransactions, type Account } from '../../lib/api'
import { shortDate } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import { accountLabel } from './labels'
import { balanceReasons, type WhyRow } from './balanceReasons'

const props = defineProps<{ iou: BalancesResponse['iou'] }>()
const emit = defineEmits<{ history: [] }>()
const { t } = useI18n()
const { me, otherName, fromMe } = useViewer()
// The debt is kept with the movements loaded for it: a newer total over an older list would show
// the difference as earlier movements.
const loaded = ref<{
  iou: BalancesResponse['iou']
  transactions: ListedTransaction[]
  accounts: Account[]
} | null>(null)

const hasDebt = computed(() => props.iou.some((balance) => balance.minor !== 0))

const { loadFailed, load } = useLoad(async (isCurrent) => {
  const { iou } = props
  if (!hasDebt.value) return
  const [transactions, accounts] = await Promise.all([fetchTransactions(), fetchAccounts()])
  if (isCurrent()) loaded.value = { iou, transactions, accounts }
})

const blocks = computed(() =>
  loaded.value
    ? balanceReasons(loaded.value.iou, loaded.value.transactions, loaded.value.accounts)
    : [],
)

function signed(minor: number, currency: BalancesResponse['iou'][number]['currency']): string {
  return `${fromMe(minor) > 0 ? '+' : '−'} ${formatMoney(Math.abs(minor), currency)}`
}

function details(row: WhyRow): string {
  const names = (codes: string[]) => codes.map((code) => accountLabel(t, code, me.value)).join(', ')
  const from = names(row.from)
  const to = names(row.to)
  // Shared dollars stay in the common account: naming it twice would say nothing.
  const movement = to && to !== from ? `${from} → ${to}`.trim() : from
  return [shortDate(row.date), movement].filter(Boolean).join(' · ')
}

watch(() => props.iou, load)
onMounted(load)
</script>

<template>
  <article v-if="hasDebt && (loadFailed || blocks.length)" class="card">
    <h2>
      {{ t('balances.why.heading') }}
      <button type="button" class="all" data-testid="why-history" @click="emit('history')">
        {{ t('balances.why.viewAll') }}
      </button>
    </h2>
    <div v-if="loadFailed" class="failed" role="alert">
      <span>{{ t('balances.why.loadError') }}</span>
      <button type="button" data-testid="why-retry" @click="load">
        {{ t('balances.why.retry') }}
      </button>
    </div>
    <template v-else>
      <div v-for="block in blocks" :key="block.currency" :data-testid="`why-${block.currency}`">
        <ul>
          <li v-for="row in block.rows" :key="row.id">
            <span class="tile"><AppIcon :name="row.icon" /></span>
            <span class="entry">
              <strong>{{ row.description }}</strong>
              <small>{{ details(row) }}</small>
            </span>
            <b :class="fromMe(row.minor) > 0 ? 'up' : 'down'">{{
              signed(row.minor, block.currency)
            }}</b>
          </li>
          <li v-if="block.earlierMinor !== 0">
            <span class="entry">{{ t('balances.why.earlier') }}</span>
            <b :class="fromMe(block.earlierMinor) > 0 ? 'up' : 'down'">
              {{ signed(block.earlierMinor, block.currency) }}
            </b>
          </li>
          <li v-if="block.opening" data-testid="why-opening">
            <span class="tile"><AppIcon :name="block.opening.icon" /></span>
            <span class="entry">
              <strong>{{ t('balances.why.opening') }}</strong>
              <small>{{ shortDate(block.opening.date) }}</small>
            </span>
            <b :class="fromMe(block.opening.minor) > 0 ? 'up' : 'down'">{{
              signed(block.opening.minor, block.currency)
            }}</b>
          </li>
        </ul>
        <p :class="['total', fromMe(block.totalMinor) > 0 ? 'up' : 'down']">
          <span>{{
            t(fromMe(block.totalMinor) > 0 ? 'balances.owesMe' : 'balances.iOwe', {
              name: otherName,
            })
          }}</span>
          <span>{{ formatMoney(Math.abs(block.totalMinor), block.currency) }}</span>
        </p>
      </div>
    </template>
  </article>
</template>

<style scoped>
/* A part of its debt card, under a rule. */
.card {
  margin-top: 12px;
  border-top: 1px solid var(--line);
  padding-top: 8px;
}

h2 {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 6px;
  margin: 0;
  color: var(--muted);
  font-size: var(--font-s);
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

button {
  min-height: 40px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--card);
  padding: 6px 12px;
  color: var(--brand);
  font-size: var(--font-s);
  font-weight: 650;
}

.all {
  border-color: transparent;
}

.failed {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
  color: var(--bad);
  font-size: var(--font-m);
}

ul {
  margin: 0;
  padding: 0;
  list-style: none;
}

li {
  display: flex;
  align-items: center;
  gap: 12px;
  border-bottom: 1px solid var(--line);
  padding: 11px 0;
  font-size: var(--font-m);
}

li:last-child {
  border-bottom: 0;
}

.tile {
  display: grid;
  width: 36px;
  height: 36px;
  flex: none;
  place-items: center;
  border-radius: var(--radius-control);
  background: var(--neutral-soft);
  color: var(--muted);
}

.entry {
  min-width: 0;
  flex: 1;
  overflow-wrap: anywhere;
}

.entry strong {
  display: block;
  font-size: var(--font-l);
}

small {
  color: var(--muted);
  font-size: var(--font-m);
}

b {
  flex: none;
  font-variant-numeric: tabular-nums;
  white-space: nowrap;
}

.up {
  color: var(--ok);
}

.down {
  color: var(--bad);
}

.total {
  display: flex;
  justify-content: space-between;
  gap: 10px;
  border-top: 2px solid var(--line);
  margin: 0;
  padding-top: 11px;
  font-size: var(--font-m);
  font-weight: 700;
}

div + div > .total,
div + div > ul {
  margin-top: 4px;
}
</style>
