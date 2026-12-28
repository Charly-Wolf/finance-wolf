<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import { accountKey } from '../../lib/accounts'
import { shortDate } from '../../lib/dates'
import { formatMoney } from '../../lib/money'
import type { HistoryRowModel } from './history'

const props = defineProps<{ row: HistoryRowModel }>()
const emit = defineEmits<{ edit: [event: Event]; void: [event: Event] }>()
const { t } = useI18n()

function names(codes: string[]): string {
  return codes
    .map((code) => {
      const key = accountKey(code)
      return key ? t(`history.accounts.${key}`) : code
    })
    .join(', ')
}

const amount = computed(() =>
  props.row.amounts.map(({ minor, currency }) => formatMoney(minor, currency)).join(' · '),
)
// The arrow stays with a single side, to tell money coming in from money going out.
const movement = computed(() => {
  const from = names(props.row.from)
  const to = names(props.row.to)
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
const effects = computed(() => {
  if (!props.row.effects) return []
  if (props.row.effects.length === 0) return [{ text: t('history.effect.none'), tone: 'same' }]
  // A settlement pays a debt off; wording it as one more debt would read backwards.
  const wording = props.row.isSettlement ? 'history.settlement' : 'history.effect'
  return props.row.effects.map(({ minor, currency }) => ({
    text: t(`${wording}.${minor > 0 ? 'danielaOwes' : 'carlosOwes'}`, {
      amount: formatMoney(Math.abs(minor), currency),
    }),
    tone: minor > 0 ? 'up' : 'down',
  }))
})
</script>

<template>
  <li :class="{ voided: row.voided }">
    <div class="head">
      <div class="entry">
        <strong class="description">{{ row.description }}</strong>
        <span v-if="row.isPayment" class="tag">{{ t('history.paymentTag') }}</span>
        <p class="meta">{{ details }}</p>
      </div>
      <div class="figures">
        <strong class="amount">{{ amount }}</strong>
        <template v-if="!row.voided && !row.isSettlement">
          <p v-for="effect in effects" :key="effect.text" :class="['effect', effect.tone]">
            {{ effect.text }}
          </p>
        </template>
      </div>
    </div>
    <p v-if="row.voided" class="pill">{{ t('history.voided') }}</p>
    <template v-else>
      <!-- A settlement reads as a sentence, too long for the narrow column. -->
      <template v-if="row.isSettlement">
        <p v-for="effect in effects" :key="effect.text">{{ effect.text }}</p>
      </template>
      <div class="actions">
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

<style scoped>
li {
  border-bottom: 1px solid var(--line);
  padding: 12px 0;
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
  max-width: 55%;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.amount {
  font-size: 14px;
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
.voided .amount {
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
