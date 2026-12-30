<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import { useViewer } from '../../composables/useViewer'
import { accountMessage } from '../../lib/accounts'
import { debtPhrase } from '../../lib/debtWording'
import { shortDate } from '../../lib/dates'
import { formatMoney, formatRate } from '../../lib/money'
import type { HistoryRowModel } from './history'

const props = defineProps<{ row: HistoryRowModel }>()
const emit = defineEmits<{ edit: [event: Event]; void: [event: Event] }>()
const { t } = useI18n()
const { me, fromMe } = useViewer()

function names(codes: string[]): string {
  return codes
    .map((code) => {
      const message = accountMessage('history', code, me.value)
      return message ? t(message) : code
    })
    .join(', ')
}

const sign = computed(() =>
  props.row.sign ? { in: '+\u00a0', out: '−\u00a0' }[props.row.sign] : '',
)
const figures = computed(() =>
  props.row.amounts.map(({ minor, currency }) => `${sign.value}${formatMoney(minor, currency)}`),
)
// A purchase shows the dollars, and under them the pesos they cost.
const amount = computed(() => (props.row.isPurchase ? figures.value[0] : figures.value.join(' · ')))
const cost = computed(() => (props.row.isPurchase ? figures.value[1] : undefined))
// The arrow stays with a single side, to tell money coming in from money going out.
const movement = computed(() => {
  const from = names(props.row.from)
  const to = names(props.row.to)
  // The opening states where money is; it did not move there.
  if (props.row.isOpening) return to
  // Shared dollars stay in the common account: naming it twice would say nothing.
  if (props.row.isPurchase && from === to) return from
  return to ? `${from} → ${to}`.trim() : from
})
const details = computed(() =>
  [
    shortDate(props.row.date),
    movement.value,
    props.row.split ? t(`history.split.${props.row.split}`) : '',
  ]
    .filter(Boolean)
    .join(' · '),
)
// Entering it again would lose the balances of Carlos that she cannot see.
const canVoid = computed(() => !(props.row.isOpening && me.value === 'D'))
// A row only speaks when the debt changes.
const effects = computed(() => {
  const { row } = props
  // The opening states where the debt starts, also when there is none.
  if (row.isOpening) {
    if (row.beforeOpening === 'included' || !row.effects) return []
    if (row.effects.length === 0) return [{ text: t('history.opening.none'), tone: 'same' }]
    return row.effects.map(({ minor, currency }) => ({
      text: t(`history.opening.${minor > 0 ? 'danielaOwes' : 'carlosOwes'}`, {
        amount: formatMoney(Math.abs(minor), currency),
      }),
      tone: fromMe(minor) > 0 ? 'up' : 'down',
    }))
  }
  return (row.effects ?? []).flatMap(({ minor, currency }) => {
    if (!row.debtBefore) return []
    return debtPhrase(t, me.value, row.debtBefore[currency], minor, currency) ?? []
  })
})
// One that the opening already had changes nothing, but still says who paid whom.
const paidWhom = computed(() => {
  if (!props.row.isSettlement || props.row.beforeOpening !== 'included') return []
  return (props.row.effects ?? []).map(({ minor }) =>
    t(`history.settlement.${minor > 0 ? 'danielaOwes' : 'carlosOwes'}`),
  )
})
</script>

<template>
  <li :class="{ voided: row.voided }">
    <div class="head">
      <span :class="['tile', row.look.tone]"><AppIcon :name="row.look.name" /></span>
      <div class="entry">
        <strong class="description">{{ row.description }}</strong>
        <span v-if="row.isPayment" class="tag">{{ t('history.paymentTag') }}</span>
        <span v-if="row.isOpening" class="tag">{{ t('history.openingTag') }}</span>
        <span v-if="row.isIncome" class="tag">{{ t('history.incomeTag') }}</span>
        <span v-if="row.isPurchase" class="tag">{{ t('history.purchaseTag') }}</span>
        <span v-if="row.beforeOpening" class="tag">
          {{ t(`history.beforeOpeningTag.${row.beforeOpening}`) }}
        </span>
        <p class="meta">{{ details }}</p>
        <p v-if="row.rate" class="rate">{{ t('history.rate', { rate: formatRate(row.rate) }) }}</p>
      </div>
      <div class="figures">
        <strong :class="['amount', { in: row.sign === 'in' }]">{{ amount }}</strong>
        <p v-if="cost" class="cost">{{ cost }}</p>
        <template v-if="!row.voided">
          <p v-for="effect in effects" :key="effect.text" :class="['effect', effect.tone]">
            {{ effect.text }}
          </p>
        </template>
      </div>
    </div>
    <p v-if="row.voided" class="pill">{{ t('history.voided') }}</p>
    <template v-else>
      <p v-for="text in paidWhom" :key="text">{{ text }}</p>
      <p v-if="row.needsOpening" class="needs-opening">{{ t('history.needsOpening') }}</p>
      <p v-if="!canVoid" class="needs-opening">{{ t('history.correctOpening') }}</p>
      <div v-if="row.editable || canVoid" class="actions">
        <button
          v-if="row.editable"
          type="button"
          class="edit"
          :data-testid="`edit-${row.id}`"
          :aria-label="t('history.editEntry', { description: row.description })"
          @click="emit('edit', $event)"
        >
          {{ t('history.edit') }}
        </button>
        <button
          v-if="canVoid"
          type="button"
          :data-testid="`void-${row.id}`"
          :aria-label="t('history.voidEntry', { description: row.description })"
          @click="emit('void', $event)"
        >
          {{ t('history.void') }}
        </button>
      </div>
    </template>
  </li>
</template>

<style scoped src="../../components/categoryTones.css"></style>
<style scoped>
.tile {
  display: grid;
  width: 40px;
  height: 40px;
  flex: none;
  place-items: center;
  border-radius: 12px;
}

li {
  border-bottom: 1px solid var(--line);
  padding: 12px 0;
}

.needs-opening {
  color: var(--muted);
  font-size: 12.5px;
}

li:last-child {
  border-bottom: 0;
}

.head {
  display: flex;
  align-items: flex-start;
  gap: 10px;
}

.entry {
  min-width: 0;
  flex: 1;
  overflow-wrap: anywhere;
}

.description {
  font-size: 14px;
}

.tag {
  display: inline-block;
  margin-left: 6px;
  border-radius: 999px;
  background: #e9edf5;
  padding: 1px 7px;
  color: #3f4c6b;
  font-size: 11px;
  font-weight: 700;
  vertical-align: middle;
}

.figures {
  flex: none;
  /* Leaves room for the description beside the icon on a 360 px phone. */
  max-width: 42%;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.amount {
  font-size: 14px;
}

.amount.in {
  color: var(--ok);
}

p.effect {
  font-weight: 700;
}

p.up {
  color: var(--ok);
}

p.down {
  color: var(--bad);
}

.voided .description,
.voided .amount,
.voided .amount.in,
.voided .cost {
  color: var(--muted);
  text-decoration: line-through;
}

p {
  margin: 4px 0 0;
  color: var(--muted);
  font-size: 12.5px;
}

.pill {
  display: inline-block;
  border-radius: 999px;
  background: #eef0f3;
  padding: 3px 9px;
  color: #4b5563;
  font-weight: 600;
}

.actions {
  display: flex;
  justify-content: flex-end;
  gap: 8px;
  margin-top: 6px;
}

button {
  min-height: 40px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--card);
  padding: 8px 14px;
  color: var(--bad);
  font-size: 13px;
  font-weight: 650;
}

button.edit {
  color: var(--brand);
}
</style>
