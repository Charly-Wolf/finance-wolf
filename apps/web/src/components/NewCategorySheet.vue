<script setup lang="ts">
import type { CategoryGroup, CategoryIcon, UsedBy } from '@finance-wolf/shared'
import { ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { createCategory, createIncomeConcept, fetchAccounts, type Account } from '../lib/api'
import { createRetryId } from '../lib/retryId'
import { categoryErrorKey } from './categoryError'
import CategorySheet from './CategorySheet.vue'

// Creates a category, or an income concept, and reads the accounts it comes with.
const props = defineProps<{ income?: boolean; initialName?: string }>()
const emit = defineEmits<{
  close: []
  created: [accounts: Account[], values: { name: string; group?: CategoryGroup }]
}>()
const { t } = useI18n()
const submitting = ref(false)
const error = ref('')
// Kept while the sheet is open: a retry after a lost answer does not create it twice.
const retry = createRetryId()

async function save(values: {
  name: string
  group?: CategoryGroup
  icon?: CategoryIcon
  turns?: boolean
  usedBy?: UsedBy
}) {
  submitting.value = true
  error.value = ''
  const id = retry.idFor(JSON.stringify(values))
  try {
    await (props.income
      ? createIncomeConcept({ id, ...values })
      : createCategory({ id, ...values, group: values.group ?? 'other' }))
    emit('created', await fetchAccounts(), values)
  } catch (cause) {
    error.value = t(categoryErrorKey(cause, props.income))
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <CategorySheet
    :income="income"
    :initial-name="initialName"
    :submitting="submitting"
    :error="error"
    @close="submitting || emit('close')"
    @save="save"
  />
</template>
