<script setup lang="ts">
import { PERSON_NAMES } from '@finance-wolf/shared'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import type { HistoryRowModel } from './history'

const props = defineProps<{ row: Pick<HistoryRowModel, 'split'>; named?: boolean }>()
const { t } = useI18n()
const people = computed(() => {
  const { split } = props.row
  if (split === 'shared') return ['C', 'D'] as const
  return split === 'carlos' ? (['C'] as const) : (['D'] as const)
})
const label = computed(() =>
  props.row.split === 'shared' ? t('history.split.shared') : PERSON_NAMES[people.value[0]],
)
</script>

<template>
  <!-- The initials and colours of the avatars: they identify the person, whoever looks. -->
  <span v-if="row.split" class="split">
    <span
      class="initials"
      :role="named ? undefined : 'img'"
      :aria-label="named ? undefined : label"
    >
      <span v-for="person in people" :key="person" :class="['initial', person]" aria-hidden="true">
        {{ person }}
      </span>
    </span>
    <template v-if="named">{{ label }}</template>
  </span>
</template>

<style scoped>
.split,
.initials {
  display: inline-flex;
  align-items: center;
}

.split {
  gap: 6px;
  vertical-align: middle;
}

.initial {
  display: grid;
  width: 18px;
  height: 18px;
  place-items: center;
  border-radius: 50%;
  color: var(--on-fill);
  font-size: var(--font-xs);
  font-weight: 700;
}

.initial + .initial {
  margin-left: -4px;
  box-shadow: 0 0 0 1.5px var(--card);
}

.C {
  background: var(--carlos);
}

.D {
  background: var(--dani);
}
</style>
