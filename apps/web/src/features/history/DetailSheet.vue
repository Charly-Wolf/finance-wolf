<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import BottomSheet from '../../components/BottomSheet.vue'
import IouEffect from '../../components/IouEffect.vue'
import { useViewer } from '../../composables/useViewer'
import { accountMessage } from '../../lib/accounts'
import { fullDate } from '../../lib/dates'
import { formatMoney, formatRate } from '../../lib/money'
import type { HistoryRowModel } from './history'
import { useRowWording } from './useRowWording'

const props = defineProps<{ row: HistoryRowModel }>()
const emit = defineEmits<{ close: []; edit: []; void: [] }>()
const { t } = useI18n()
const { me } = useViewer()
const { purpose, amount, debtChanges } = useRowWording()

function names(codes: string[]): string {
  return codes
    .map((code) => {
      const message = accountMessage('history', code, me.value)
      return message ? t(message) : code
    })
    .join(', ')
}

const lines = computed(() => {
  const { row } = props
  const line = (label: string, value: string | undefined) =>
    value ? [{ label: t(`history.detail.${label}`), value }] : []
  // The opening's figures and accounts are shown where they are corrected.
  if (row.isOpening) return line('date', fullDate(row.date))

  const cost = row.isPurchase ? row.amounts[1] : undefined
  const from = names(row.from)
  const to = names(row.to)
  return [
    ...line('date', fullDate(row.date)),
    ...line('amount', amount(row)),
    ...line('cost', cost && formatMoney(cost.minor, cost.currency)),
    ...line('rate', row.rate && t('history.rate', { rate: formatRate(row.rate) })),
    ...line('type', row.isPayment ? t('history.bill') : undefined),
    ...line(row.concept ? 'concept' : row.category ? 'category' : 'kind', purpose(row)),
    ...line('split', row.split && t(`history.split.${row.split}`)),
    ...line(row.sign === 'out' || row.isPurchase ? 'paidFrom' : 'from', from),
    ...line(row.sign === 'in' ? 'receivedIn' : 'to', to),
    ...line(
      'opening',
      row.beforeOpening ? t(`history.beforeOpeningTag.${row.beforeOpening}`) : undefined,
    ),
  ]
})
const effects = computed(() => debtChanges(props.row))
// Entering it again would lose the balances of Carlos that she cannot see.
const canVoid = computed(() => !props.row.voided && !(props.row.isOpening && me.value === 'D'))
</script>

<template>
  <BottomSheet labelledby="detail-title" @close="emit('close')">
    <div class="heading">
      <h3 id="detail-title">{{ row.description }}</h3>
      <button
        type="button"
        class="close"
        data-testid="detail-close"
        :aria-label="t('history.close')"
        @click="emit('close')"
      >
        <AppIcon name="close" />
      </button>
    </div>
    <p v-if="row.voided" class="hint">{{ t('history.voided') }}</p>
    <dl>
      <div v-for="line in lines" :key="line.label">
        <dt>{{ line.label }}</dt>
        <dd>{{ line.value }}</dd>
      </div>
    </dl>
    <p v-if="row.isOpening" class="hint">{{ t('history.openingHint') }}</p>
    <IouEffect v-for="effect in effects" :key="effect.text" icon="scale">
      <span :class="effect.tone">{{ effect.text }}.</span>
    </IouEffect>
    <p v-if="row.needsOpening && !row.voided" class="hint">{{ t('history.needsOpening') }}</p>
    <button
      v-if="row.editable"
      type="button"
      class="action"
      :data-testid="`edit-${row.id}`"
      @click="emit('edit')"
    >
      {{ t('history.edit') }}
    </button>
    <button
      v-if="canVoid"
      type="button"
      class="action"
      :data-testid="`void-${row.id}`"
      @click="emit('void')"
    >
      {{ t('history.void') }}
    </button>
  </BottomSheet>
</template>

<style scoped>
h3,
p,
dl,
dd {
  margin: 0;
}

h3 {
  min-width: 0;
  font-size: 17px;
  overflow-wrap: anywhere;
}

.heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 8px;
}

.close {
  display: flex;
  width: 44px;
  height: 44px;
  flex: none;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--muted);
}

dl > div {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  border-bottom: 1px solid var(--line);
  padding: 9px 0;
  font-size: 14px;
}

dt {
  color: var(--muted);
}

dd {
  text-align: right;
  font-weight: 600;
  overflow-wrap: anywhere;
}

.hint {
  color: var(--muted);
  font-size: 13px;
}

.up {
  color: var(--ok);
}

.down {
  color: var(--bad);
}

.action {
  min-height: 46px;
  border: 1px solid var(--line);
  border-radius: 14px;
  background: var(--card);
  color: var(--text);
  font: inherit;
  font-size: 15px;
  font-weight: 700;
}
</style>
