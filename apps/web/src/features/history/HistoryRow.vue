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
  [movement.value, props.row.split ? t(`history.split.${props.row.split}`) : '']
    .filter(Boolean)
    .join(' · '),
)
const effects = computed(() => {
  if (!props.row.effects) return []
  if (props.row.effects.length === 0) return [t('history.effect.none')]
  // A settlement pays a debt off; wording it as one more debt would read backwards.
  const wording = props.row.isSettlement ? 'history.settlement' : 'history.effect'
  return props.row.effects.map(({ minor, currency }) =>
    t(`${wording}.${minor > 0 ? 'danielaOwes' : 'carlosOwes'}`, {
      amount: formatMoney(Math.abs(minor), currency),
    }),
  )
})
</script>

<template>
  <li :class="{ voided: row.voided }">
    <div class="head">
      <span class="date">{{ shortDate(row.date) }}</span>
      <strong class="description">{{ row.description }}</strong>
      <strong class="amount">{{ amount }}</strong>
    </div>
    <p>{{ details }}</p>
    <p v-if="row.voided" class="pill">{{ t('history.voided') }}</p>
    <template v-else>
      <p v-for="effect in effects" :key="effect">{{ effect }}</p>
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
  align-items: baseline;
  gap: 8px;
}

.date {
  flex: none;
  color: var(--muted);
  font-size: 12px;
}

.description {
  min-width: 0;
  flex: 1;
  overflow-wrap: anywhere;
  font-size: 14px;
}

.amount {
  font-size: 14px;
  text-align: right;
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
