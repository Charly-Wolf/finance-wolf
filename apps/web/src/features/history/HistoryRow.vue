<script setup lang="ts">
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import type { HistoryRowModel } from './history'
import MoneyText from './MoneyText.vue'
import SplitTag from './SplitTag.vue'
import { useRowWording } from './useRowWording'

const props = defineProps<{ row: HistoryRowModel }>()
const emit = defineEmits<{ open: [event: Event] }>()
const { t } = useI18n()
const { purpose, amount, cost, debtChanges, openingDebt } = useRowWording()

const what = computed(() => purpose(props.row))
const paid = computed(() => cost(props.row))
const effects = computed(() => [...openingDebt(props.row), ...debtChanges(props.row)])
</script>

<template>
  <li :class="{ voided: row.voided }">
    <button type="button" :data-testid="`row-${row.id}`" @click="emit('open', $event)">
      <span :class="['tile', row.look.tone]"><AppIcon :name="row.look.name" /></span>
      <span class="entry">
        <strong class="description">{{ row.description }}</strong>
        <span v-if="row.beforeOpening" :class="['tag', row.beforeOpening]">
          {{ t(`history.beforeOpeningTag.${row.beforeOpening}`) }}
        </span>
        <span v-if="what || row.split" class="meta">
          <template v-if="what">{{ what }}</template>
          <template v-if="what && row.split">{{ ' · ' }}</template>
          <SplitTag :row="row" />
        </span>
        <span v-if="row.voided" class="pill">{{ t('history.voided') }}</span>
      </span>
      <span class="figures">
        <!-- The opening's total would add up money of different owners. -->
        <strong v-if="!row.isOpening" :class="['amount', { in: row.sign === 'in' }]">
          <MoneyText :text="amount(row)" />
        </strong>
        <span v-if="paid" class="cost"><MoneyText :text="paid" /></span>
        <span v-for="effect in effects" :key="effect.text" :class="['effect', effect.tone]">
          {{ effect.text }}
        </span>
      </span>
    </button>
  </li>
</template>

<style scoped src="../../components/categoryTones.css"></style>
<style scoped>
li {
  border-bottom: 1px solid var(--line);
}

li:last-child {
  border-bottom: 0;
}

button {
  display: flex;
  width: 100%;
  align-items: flex-start;
  gap: 10px;
  border: 0;
  background: none;
  padding: 12px 0;
  color: inherit;
  font: inherit;
  text-align: left;
  cursor: pointer;
}

.tile {
  display: grid;
  width: 40px;
  height: 40px;
  flex: none;
  place-items: center;
  border-radius: var(--radius-control);
}

.entry {
  min-width: 0;
  flex: 1;
  overflow-wrap: anywhere;
}

.description {
  font-size: var(--font-l);
}

.tag {
  display: inline-block;
  margin-left: 6px;
  border-radius: var(--radius-pill);
  background: var(--bills-soft);
  padding: 1px 7px;
  color: var(--bills);
  font-size: var(--font-xs);
  font-weight: 700;
  vertical-align: middle;
}

.tag.forgotten {
  background: var(--warn-soft);
  color: var(--warn-text);
}

.meta,
.cost,
.effect {
  display: block;
  margin-top: 4px;
  color: var(--muted);
  font-size: var(--font-m);
}

.figures {
  flex: none;
  /* Leaves room for the description beside the icon on a 360 px phone. */
  max-width: 42%;
  text-align: right;
  font-variant-numeric: tabular-nums;
}

.amount {
  font-size: var(--font-l);
}

.amount.in {
  display: inline-block;
  /* The figure stays in line with the ones above and below. */
  margin-right: calc(-1 * var(--space-s));
  border-radius: var(--radius-pill);
  background: var(--ok);
  padding: var(--space-xs) var(--space-s);
  color: var(--on-fill);
}

.effect {
  font-weight: 700;
}

.effect.up {
  color: var(--ok);
}

.effect.down {
  color: var(--bad);
}

.voided .description,
.voided .amount,
.voided .amount.in,
.voided .cost {
  color: var(--muted);
  text-decoration: line-through;
}

.voided .amount.in {
  margin-right: 0;
  background: none;
  padding: 0;
}

.pill {
  display: table;
  margin-top: 4px;
  border-radius: var(--radius-pill);
  background: var(--neutral-soft);
  padding: 3px 9px;
  color: var(--muted);
  font-size: var(--font-m);
  font-weight: 600;
}
</style>
