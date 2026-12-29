<script setup lang="ts">
import type { LiveOpening } from '@finance-wolf/shared'
import { computed, nextTick, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import MovementForm from '../../components/MovementForm.vue'
import { useEurInUse } from '../../composables/useEurInUse'
import {
  fetchAccounts,
  fetchOpening,
  isOpeningRefusal,
  postTransaction,
  type Account,
} from '../../lib/api'
import { buildQuickAddPreset, buildUsdPurchase } from '../../lib/quickAdd'
import { createRetryId } from '../../lib/retryId'
import UsdPurchaseForm from './UsdPurchaseForm.vue'

const emit = defineEmits<{ saved: [date: string] }>()
const { t } = useI18n()
const eurInUse = useEurInUse()
const accounts = ref<Account[]>([])
const opening = ref<LiveOpening | null>(null)
const kinds = ['expense', 'income', 'usd'] as const
const kind = ref<(typeof kinds)[number]>('expense')
const form = ref<InstanceType<typeof MovementForm> | null>(null)
const usdForm = ref<InstanceType<typeof UsdPurchaseForm> | null>(null)
const loadingAccounts = ref(true)
const submitting = ref(false)
const loadFailed = ref(false)
type FormError =
  'quickAdd.saveError' | 'errors.beforeCutoff' | 'beforeOpening.answer' | 'beforeOpening.changed'
const formError = ref<FormError | null>(null)
// Kept here: the form that is off screen cannot be asked.
const movementDirty = ref(false)
const usdDirty = ref(false)
/** The form on screen asks about the opening and has no answer yet. */
const unanswered = computed(() => !!(kind.value === 'usd' ? usdForm.value : form.value)?.unanswered)
// One per form: saving on one side must not forget the ID of a failed write on the other.
const movementRetry = createRetryId()
const usdRetry = createRetryId()

/** False when it cannot be read: the API still refuses an unanswered earlier date. */
async function loadOpening(): Promise<boolean> {
  try {
    opening.value = await fetchOpening()
    return true
  } catch {
    return false
  }
}

onMounted(async () => {
  void loadOpening()
  try {
    accounts.value = await fetchAccounts()
  } catch {
    loadFailed.value = true
  } finally {
    loadingAccounts.value = false
  }
})

function show(next: (typeof kinds)[number]) {
  kind.value = next
  formError.value = null
}

/** The form on screen, and how to build its request once it has an ID. */
function reading() {
  if (kind.value === 'usd') {
    const current = usdForm.value
    const values = current?.read()
    if (!current || !values) return undefined
    return {
      form: current,
      retry: usdRetry,
      values,
      build: (id: string) => buildUsdPurchase({ ...values, id }),
    }
  }
  const current = form.value
  const values = current?.read()
  if (!current || !values) return undefined
  return {
    form: current,
    retry: movementRetry,
    values,
    build: (id: string) => buildQuickAddPreset({ ...values, id }),
  }
}

async function submit() {
  formError.value = null

  const current = reading()
  if (!current) {
    const shown = kind.value === 'usd' ? usdForm.value : form.value
    formError.value = shown?.unanswered ? 'beforeOpening.answer' : 'quickAdd.saveError'
    return
  }

  submitting.value = true
  try {
    const id = current.retry.idFor(JSON.stringify(current.values))
    await postTransaction(current.build(id))
    emit('saved', current.values.date)
  } catch (error) {
    if (!isOpeningRefusal(error)) formError.value = 'quickAdd.saveError'
    else if (!(await loadOpening())) formError.value = 'errors.beforeCutoff'
    else if ('beforeOpening' in current.values) {
      current.form.askAgain()
      formError.value = 'beforeOpening.changed'
    } else {
      // Wait for the question to appear with the opening just read.
      await nextTick()
      formError.value = current.form.unanswered ? 'beforeOpening.answer' : 'errors.beforeCutoff'
    }
  } finally {
    submitting.value = false
  }
}

defineExpose({
  /** Something would be lost by leaving. */
  dirty: computed(() => movementDirty.value || usdDirty.value),
  busy: submitting,
})
</script>

<template>
  <section class="quick-add" :aria-busy="loadingAccounts">
    <form class="quick-add__form" @submit.prevent="submit">
      <div class="kind" role="group" :aria-label="t('quickAdd.kind.label')">
        <button
          v-for="option in kinds"
          :key="option"
          type="button"
          :data-testid="`kind-${option}`"
          :class="{ selected: kind === option }"
          :aria-pressed="kind === option"
          :disabled="submitting"
          @click="show(option)"
        >
          {{ t(`quickAdd.kind.${option}`) }}
        </button>
      </div>
      <!-- Kept alive so switching keeps what was typed; hidden required fields would block saving. -->
      <KeepAlive>
        <UsdPurchaseForm
          v-if="kind === 'usd'"
          ref="usdForm"
          :accounts="accounts"
          :opening="opening"
          @dirty="usdDirty = $event"
        />
        <MovementForm
          v-else
          ref="form"
          :accounts="accounts"
          :income="kind === 'income'"
          :show-eur="eurInUse"
          :opening="opening"
          @dirty="movementDirty = $event"
        />
      </KeepAlive>
      <p v-if="loadFailed" class="message error">{{ t('quickAdd.loadError') }}</p>
      <p v-if="formError" class="message error">{{ t(formError) }}</p>

      <!-- Without accounts the browser's required check would swallow the click silently. -->
      <button
        class="submit"
        data-testid="quick-add-submit"
        :class="{ blocked: unanswered || (kind === 'usd' && usdForm?.blocked) }"
        :disabled="
          loadingAccounts || submitting || unanswered || (kind === 'usd' && usdForm?.blocked)
        "
      >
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

.kind {
  display: flex;
  width: 320px;
  max-width: 100%;
  align-self: center;
  padding: 3px;
  border-radius: 12px;
  background: #e9ebef;
}

.kind button {
  flex: 1;
  border: 0;
  border-radius: 9px;
  background: transparent;
  padding: 7px 0;
  color: #4b5563;
  font-size: 13px;
  font-weight: 600;
}

.kind button.selected {
  background: var(--card);
  color: var(--text);
  box-shadow: var(--shadow);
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

.submit.blocked {
  cursor: not-allowed;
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
