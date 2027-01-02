<script setup lang="ts">
import { PERSON_NAMES } from '@finance-wolf/shared'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import PersonInitials from '../../components/PersonInitials.vue'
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
    <PersonInitials
      :people="people"
      :role="named ? undefined : 'img'"
      :aria-label="named ? undefined : label"
    />
    <template v-if="named">{{ label }}</template>
  </span>
</template>

<style scoped>
.split {
  display: inline-flex;
  align-items: center;
  gap: 6px;
  vertical-align: middle;
}
</style>
