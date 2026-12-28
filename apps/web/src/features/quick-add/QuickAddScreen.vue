<script setup lang="ts">
import { onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import MovementForm from '../../components/MovementForm.vue'
import { fetchAccounts, isBeforeCutoff, postTransaction, type Account } from '../../lib/api'
import { buildQuickAddPreset } from '../../lib/quickAdd'
import { createRetryId } from '../../lib/retryId'

const { t } = useI18n()
const accounts = ref<Account[]>([])
const form = ref<InstanceType<typeof MovementForm> | null>(null)
const loadingAccounts = ref(true)
const submitting = ref(false)
const loadFailed = ref(false)
const formError = ref<'quickAdd.saveError' | 'errors.beforeCutoff' | null>(null)
const saved = ref(false)
const retry = createRetryId()

onMounted(async () => {
  try {
    accounts.value = await fetchAccounts()
  } catch {
    loadFailed.value = true
  } finally {
    loadingAccounts.value = false
  }
})

async function submit() {
  saved.value = false
  formError.value = null

  const values = form.value?.read()
  if (!values) {
    formError.value = 'quickAdd.saveError'
    return
  }

  submitting.value = true
  try {
    const id = retry.idFor(JSON.stringify(values))
    await postTransaction(buildQuickAddPreset({ ...values, id }))
    saved.value = true
    form.value?.clear()
    retry.reset()
  } catch (error) {
    formError.value = isBeforeCutoff(error) ? 'errors.beforeCutoff' : 'quickAdd.saveError'
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <section class="quick-add" :aria-busy="loadingAccounts">
    <form class="quick-add__form" @submit.prevent="submit">
      <MovementForm ref="form" :accounts="accounts" />
      <p v-if="loadFailed" class="message error">{{ t('quickAdd.loadError') }}</p>
      <p v-if="formError" class="message error">{{ t(formError) }}</p>
      <p v-if="saved" class="message success">{{ t('quickAdd.saved') }}</p>

      <button class="submit" data-testid="quick-add-submit" :disabled="submitting">
        {{ submitting ? t('quickAdd.saving') : t('quickAdd.save') }}
      </button>
    </form>
  </section>
</template>

<style scoped>
.quick-add {
  width: min(100%, 560px);
  margin: 0 auto;
  color: var(--text);
}

.quick-add__form {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

button {
  border: 1px solid var(--line);
  border-radius: 13px;
  background: var(--card);
  color: var(--text);
  font: inherit;
  cursor: pointer;
}

button:disabled {
  cursor: wait;
  opacity: 0.7;
}

.message {
  margin: 0;
  border-radius: 12px;
  padding: 10px 12px;
  font-size: 14px;
}

.error {
  background: var(--bad-soft);
  color: #a31d26;
}

.success {
  background: var(--ok-soft);
  color: var(--ok);
}

.submit {
  width: 100%;
  border-color: var(--brand);
  border-radius: 14px;
  background: var(--brand);
  padding: 14px;
  color: #fff;
  font-size: 15px;
  font-weight: 700;
}
</style>
