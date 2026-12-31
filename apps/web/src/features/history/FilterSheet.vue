<script setup lang="ts">
import { dateOnlySchema, type MovementFilter } from '@finance-wolf/shared'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { todayInBuenosAires } from '../../lib/dates'
import AppIcon from '../../components/AppIcon.vue'
import BottomSheet from '../../components/BottomSheet.vue'
import { categoryLabel, periodLabel, type FilterOptions } from './filterLabels'
import SplitTag from './SplitTag.vue'

const props = defineProps<{ filter: MovementFilter; options: FilterOptions }>()
const emit = defineEmits<{ close: []; apply: [filter: MovementFilter]; clear: [] }>()
const { t } = useI18n()

const periodModes = ['year', 'month', 'day'] as const
const types = ['expense', 'income', 'transfer', 'fx', 'settlement', 'opening'] as const

const people = ['carlos', 'daniela', 'shared'] as const
/** The types whose entries have no split. */
const unsplit: readonly string[] = ['transfer', 'settlement', 'opening']

const { period, type, person, category, concept, voided } = props.filter
type Mode = (typeof periodModes)[number]
const modeOf = (value: string): Mode =>
  value.length === 4 ? 'year' : value.length === 7 ? 'month' : 'day'
/** None chosen means all of them. */
const mode = ref<Mode | null>(period ? modeOf(period) : null)
const chosenPeriod = ref(period ?? '')
const chosenType = ref<(typeof types)[number] | ''>(type ?? '')
const chosenPerson = ref<(typeof people)[number] | ''>(person ?? '')
const chosenCategory = ref(category ?? '')
const chosenConcept = ref(concept ?? '')
const showVoided = ref(!!voided)

const periods = computed(() =>
  mode.value === 'year'
    ? [...new Set(props.options.months.map((month) => month.slice(0, 4)))]
    : props.options.months,
)

/** A second tap on the chosen one removes it. */
function setMode(next: Mode) {
  mode.value = mode.value === next ? null : next
  // The newest year or month, or today; there is none while nothing is recorded.
  chosenPeriod.value =
    mode.value === null
      ? ''
      : mode.value === 'day'
        ? todayInBuenosAires()
        : (periods.value[0] ?? '')
}

const isDate = (value: string) => dateOnlySchema.safeParse(value).success

function apply() {
  const chosen: MovementFilter = {}
  // A typed date may have a year of six digits, or not be there at all.
  if (chosenPeriod.value && (mode.value !== 'day' || isDate(chosenPeriod.value))) {
    chosen.period = chosenPeriod.value
  }
  if (chosenType.value) chosen.type = chosenType.value
  if (chosenPerson.value && !unsplit.includes(chosenType.value)) chosen.person = chosenPerson.value
  if (chosenType.value === 'expense' && chosenCategory.value) {
    chosen.category = chosenCategory.value
  }
  if (chosenType.value === 'income' && chosenConcept.value) chosen.concept = chosenConcept.value
  if (showVoided.value) chosen.voided = '1'
  emit('apply', chosen)
}
</script>

<template>
  <BottomSheet labelledby="filter-title" @close="emit('close')" @submit="apply">
    <div class="heading">
      <h3 id="filter-title">{{ t('history.filters.title') }}</h3>
      <button
        type="button"
        class="close"
        :aria-label="t('history.close')"
        data-testid="filter-close"
        @click="emit('close')"
      >
        <AppIcon name="close" />
      </button>
    </div>

    <fieldset>
      <legend>{{ t('history.filters.period') }}</legend>
      <div class="chips">
        <button
          v-for="option in periodModes"
          :key="option"
          type="button"
          class="chip"
          :aria-pressed="mode === option"
          :data-testid="`filter-period-${option}`"
          @click="setMode(option)"
        >
          {{ t(`history.filters.${option}`) }}
          <!-- Says that a second tap removes it. -->
          <AppIcon v-if="mode === option" name="close" />
        </button>
      </div>
      <input
        v-if="mode === 'day'"
        v-model="chosenPeriod"
        type="date"
        max="9999-12-31"
        :aria-label="t('history.filters.day')"
        data-testid="filter-period"
      />
      <select
        v-else-if="mode"
        v-model="chosenPeriod"
        :aria-label="t(`history.filters.${mode}`)"
        data-testid="filter-period"
      >
        <option v-for="option in periods" :key="option" :value="option">
          {{ periodLabel(option) }}
        </option>
      </select>
    </fieldset>

    <fieldset>
      <legend>{{ t('history.filters.type') }}</legend>
      <div class="chips">
        <button
          v-for="option in types"
          :key="option"
          type="button"
          class="chip"
          :aria-pressed="chosenType === option"
          :data-testid="`filter-type-${option}`"
          @click="chosenType = chosenType === option ? '' : option"
        >
          {{ t(`history.filters.${option}`) }}
          <AppIcon v-if="chosenType === option" name="close" />
        </button>
      </div>
    </fieldset>

    <label v-if="chosenType === 'expense'">
      {{ t('history.filters.category') }}
      <select v-model="chosenCategory" data-testid="filter-category">
        <option value="">{{ t('history.filters.anyCategory') }}</option>
        <option v-for="option in options.categories" :key="option.id" :value="option.id">
          {{ categoryLabel(t, option) }}
        </option>
      </select>
    </label>
    <label v-if="chosenType === 'income'">
      {{ t('history.filters.concept') }}
      <select v-model="chosenConcept" data-testid="filter-concept">
        <option value="">{{ t('history.filters.anyConcept') }}</option>
        <option v-for="option in options.concepts" :key="option.id" :value="option.id">
          {{ option.name }}
        </option>
      </select>
    </label>

    <fieldset v-if="!unsplit.includes(chosenType)">
      <legend>{{ t('history.filters.person') }}</legend>
      <div class="chips">
        <button
          v-for="option in people"
          :key="option"
          type="button"
          class="chip"
          :aria-pressed="chosenPerson === option"
          :data-testid="`filter-person-${option}`"
          @click="chosenPerson = chosenPerson === option ? '' : option"
        >
          <SplitTag :row="{ split: option }" />
          <AppIcon v-if="chosenPerson === option" name="close" />
        </button>
      </div>
    </fieldset>

    <label class="check">
      <input v-model="showVoided" type="checkbox" data-testid="history-show-voided" />
      {{ t('history.filters.showVoided') }}
    </label>

    <button class="confirm" data-testid="filter-apply">{{ t('history.filters.apply') }}</button>
    <button type="button" class="plain" data-testid="filter-clear" @click="emit('clear')">
      {{ t('history.clearFilters') }}
    </button>
  </BottomSheet>
</template>

<style scoped>
h3,
p {
  margin: 0;
}

h3 {
  font-size: var(--font-xl);
}

.heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.close {
  display: flex;
  width: 44px;
  height: 44px;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--muted);
}

fieldset {
  min-width: 0;
  margin: 0;
  border: 0;
  padding: 0;
}

fieldset,
label {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

legend,
label {
  color: var(--muted);
  font-size: var(--font-m);
  font-weight: 600;
}

legend {
  margin-bottom: 6px;
  padding: 0;
}

.chips {
  display: flex;
  flex-wrap: wrap;
  gap: 8px;
}

.chip {
  display: flex;
  min-height: 40px;
  align-items: center;
  gap: 6px;
  border: 1px solid var(--line);
  border-radius: var(--radius-pill);
  background: var(--card);
  padding: 8px 14px;
  color: var(--text);
  font-size: var(--font-m);
  font-weight: 600;
}

.chip[aria-pressed='true'] {
  border-color: var(--area);
  background: var(--area);
  color: var(--on-fill);
}

input[type='date'],
select {
  width: 100%;
  min-width: 0;
  min-height: 46px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--card);
  padding: 10px 12px;
  color: var(--text);
  font-size: var(--font-l);
  font-weight: 400;
}

.check {
  min-height: 40px;
  flex-direction: row;
  align-items: center;
  gap: 8px;
  font-size: var(--font-l);
}

.check input {
  width: 18px;
  height: 18px;
  accent-color: var(--area);
}

.confirm,
.plain {
  border: 1px solid var(--line);
  border-radius: var(--radius-panel);
  background: var(--card);
  padding: 14px;
  color: var(--text);
  font-size: var(--font-l);
  font-weight: 700;
}

.confirm {
  border-color: var(--brand);
  background: var(--brand);
  color: var(--on-fill);
}
</style>
