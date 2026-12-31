<script setup lang="ts">
import {
  bankDifference,
  differencePreset,
  type BankCheck,
  type LiveOpening,
} from '@finance-wolf/shared'
import { computed, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AmountInput from '../../components/AmountInput.vue'
import AppIcon from '../../components/AppIcon.vue'
import BottomSheet from '../../components/BottomSheet.vue'
import MovementForm from '../../components/MovementForm.vue'
import {
  fetchAccounts,
  fetchOpening,
  isOpeningRefusal,
  postBankCheck,
  type Account,
} from '../../lib/api'
import { numericDate } from '../../lib/dates'
import { formatMoney, minorToAmountInput, parseBalanceMinor } from '../../lib/money'
import { buildQuickAddPreset, type MovementValues } from '../../lib/quickAdd'
import { createEntrySaver } from '../../lib/entrySaver'
import { createRetryId } from '../../lib/retryId'
import { differenceMovement, type CheckedAccount } from './bankCheck'

// Mounted once per check, so it starts with an empty figure.
const props = defineProps<{ account: CheckedAccount; title: string }>()
const emit = defineEmits<{
  close: []
  /** Something was stored: the balances or the last check are other ones now. */
  changed: []
}>()
const { t } = useI18n()

const step = ref<'enter' | 'result' | 'record'>('enter')
const typed = ref('')
const check = ref<BankCheck | null>(null)
const saving = ref(false)
/** Only reading: the sheet can be left. */
const reading = ref(false)
const busy = computed(() => saving.value || reading.value)
const error = ref<string | null>(null)
const accounts = ref<Account[]>([])
const opening = ref<LiveOpening | null>(null)
const movement = ref<MovementValues>()
const form = ref<InstanceType<typeof MovementForm> | null>(null)
const checkRetry = createRetryId()
const movementSaver = createEntrySaver()

const amount = (minor: number) => formatMoney(minor, props.account.currency)
const difference = computed(() => (check.value ? bankDifference(check.value) : 0))
const recordable = computed(() => !!differencePreset(props.account, difference.value))

function close() {
  // What is being saved would end without anyone seeing how.
  if (!saving.value) emit('close')
}

/** Stores a check and shows how it went. */
async function verify(bankMinor: number) {
  const request = { accountId: props.account.id, bankMinor }
  check.value = await postBankCheck({ ...request, id: checkRetry.idFor(JSON.stringify(request)) })
  // The same figure entered again is another check.
  checkRetry.reset()
  step.value = 'result'
}

async function submitFigure() {
  const bankMinor = typed.value.trim() ? parseBalanceMinor(typed.value) : undefined
  if (bankMinor === undefined) {
    error.value = 'bankCheck.invalid'
    return
  }
  saving.value = true
  error.value = null
  try {
    await verify(bankMinor)
    emit('changed')
  } catch {
    error.value = 'bankCheck.saveError'
  } finally {
    saving.value = false
  }
}

async function startRecording() {
  if (!check.value) return
  reading.value = true
  error.value = null
  try {
    // Without the opening the API still refuses an unanswered earlier date.
    const [list, live] = await Promise.all([fetchAccounts(), fetchOpening().catch(() => null)])
    accounts.value = list
    opening.value = live
    movement.value = differenceMovement(
      props.account,
      check.value,
      list,
      t('bankCheck.recordDescription'),
    )
    step.value = 'record'
  } catch {
    error.value = 'bankCheck.accountsError'
  } finally {
    reading.value = false
  }
}

/** The opening refused the movement: ask about the one that is live now. */
async function askAboutOpening(answered: boolean) {
  reading.value = true
  try {
    opening.value = await fetchOpening()
  } catch {
    error.value = 'errors.beforeCutoff'
    return
  } finally {
    reading.value = false
  }
  if (answered) {
    form.value?.askAgain()
    error.value = opening.value ? 'beforeOpening.changed' : 'beforeOpening.removed'
    return
  }
  // Wait for the question to appear with the opening just read.
  await nextTick()
  error.value = form.value?.unanswered ? 'beforeOpening.answer' : 'errors.beforeCutoff'
}

const unsaved = {
  failed: 'bankCheck.recordError',
  unknown: 'errors.saveUnknown',
  earlier: 'errors.savedEarlier',
}

async function submitMovement() {
  if (!check.value) return
  const values = form.value?.read()
  if (!values) {
    // A missing field says so itself.
    if (form.value?.showErrors()) error.value = null
    else {
      error.value = form.value?.unanswered ? 'beforeOpening.answer' : 'bankCheck.recordIncomplete'
    }
    return
  }
  const { bankMinor } = check.value
  saving.value = true
  error.value = null
  try {
    const outcome = await movementSaver.save((id) => buildQuickAddPreset({ ...values, id }))
    if (outcome !== 'saved') {
      saving.value = false
      error.value = unsaved[outcome]
      if (outcome === 'earlier') emit('changed')
      return
    }
  } catch (failure) {
    saving.value = false
    if (isOpeningRefusal(failure)) await askAboutOpening('beforeOpening' in values)
    else error.value = 'bankCheck.recordError'
    return
  }
  // From here on the movement exists: whatever happens next must not offer to save it again.
  try {
    await verify(bankMinor)
  } catch {
    typed.value = bankMinor === 0 ? '0' : minorToAmountInput(bankMinor)
    step.value = 'enter'
    error.value = 'bankCheck.recheckError'
  } finally {
    saving.value = false
    emit('changed')
  }
}

function submit() {
  if (busy.value) return
  if (step.value === 'enter') void submitFigure()
  else if (step.value === 'record') void submitMovement()
  else if (recordable.value) void startRecording()
  else close()
}
</script>

<template>
  <BottomSheet
    novalidate
    labelledby="bank-check-title"
    :busy="saving"
    @close="close"
    @submit="submit"
  >
    <div class="heading">
      <h3 id="bank-check-title">
        {{ step === 'record' ? t('bankCheck.record') : title }}
      </h3>
      <button
        type="button"
        class="close"
        :aria-label="t('bankCheck.close')"
        :disabled="saving"
        @click="close"
      >
        <AppIcon name="close" />
      </button>
    </div>

    <template v-if="step === 'enter'">
      <p class="figure">
        <span>{{ t('bankCheck.app') }}</span>
        <strong>{{ amount(account.minor) }}</strong>
      </p>
      <label class="field">
        <span>{{ t('bankCheck.bankInput', { currency: account.currency }) }}</span>
        <AmountInput
          v-model="typed"
          placeholder="0,00"
          data-testid="bank-check-amount"
          :readonly="busy"
          required
        />
      </label>
      <p class="hint">{{ t('bankCheck.hint') }}</p>
    </template>

    <template v-else-if="step === 'result' && check">
      <p class="figure">
        <span>{{ t('bankCheck.app') }}</span>
        <strong>{{ amount(check.appMinor) }}</strong>
      </p>
      <p class="figure">
        <span>{{ t('bankCheck.bank') }}</span>
        <strong>{{ amount(check.bankMinor) }}</strong>
      </p>
      <p
        :class="['result', difference === 0 ? 'match' : 'differs']"
        role="status"
        data-testid="bank-check-result"
      >
        <AppIcon :name="difference === 0 ? 'check' : 'alert'" />
        <span v-if="difference === 0">
          {{ t('bankCheck.matches', { date: numericDate(check.date) }) }}
        </span>
        <span v-else>
          {{
            t(difference < 0 ? 'bankCheck.resultLess' : 'bankCheck.resultMore', {
              amount: amount(Math.abs(difference)),
            })
          }}
          <template v-if="!recordable">{{ t('bankCheck.missing') }}</template>
        </span>
      </p>
    </template>

    <MovementForm
      v-else-if="movement"
      ref="form"
      :accounts="accounts"
      :initial="movement"
      :opening="opening"
    />

    <p v-if="error" class="error" role="alert">{{ t(error) }}</p>

    <button
      v-if="step !== 'result' || recordable || difference === 0"
      class="primary"
      data-testid="bank-check-submit"
      :disabled="busy"
    >
      <template v-if="step === 'result'">
        {{ t(recordable ? 'bankCheck.record' : 'bankCheck.done') }}
      </template>
      <template v-else>{{ t(saving ? 'bankCheck.saving' : 'bankCheck.save') }}</template>
    </button>
    <button
      v-if="step === 'result' && difference !== 0"
      type="button"
      class="secondary"
      :disabled="saving"
      @click="close"
    >
      {{ t('bankCheck.close') }}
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

.heading,
.figure {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.figure {
  font-size: var(--font-m);
}

.figure span,
.hint,
.field {
  color: var(--muted);
}

.figure strong {
  font-size: var(--font-l);
}

.hint {
  font-size: var(--font-s);
}

.close {
  display: grid;
  min-width: 44px;
  min-height: 44px;
  place-items: center;
  border: 0;
  background: transparent;
  color: var(--muted);
  cursor: pointer;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  font-size: var(--font-m);
  font-weight: 600;
}

.field input {
  width: 100%;
  min-height: 44px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--card);
  padding: 9px 13px;
  color: var(--text);
  font: inherit;
  font-size: var(--font-title);
  font-weight: 700;
}

.result,
.error {
  border-radius: var(--radius-panel);
  padding: 10px 12px;
  font-size: var(--font-m);
}

.result {
  display: flex;
  align-items: center;
  gap: 10px;
}

.result :deep(.icon) {
  width: 20px;
  height: 20px;
  flex: none;
}

.match {
  background: var(--brand-soft);
  color: var(--brand);
}

.differs {
  background: var(--warn-soft);
  color: var(--warn-text);
}

.error {
  background: var(--bad-soft);
  color: var(--bad-text);
}

.primary,
.secondary {
  border: 1px solid var(--line);
  border-radius: var(--radius-panel);
  background: var(--card);
  padding: 14px;
  color: var(--text);
  font: inherit;
  font-size: var(--font-l);
  font-weight: 700;
  cursor: pointer;
}

.primary {
  border-color: var(--brand);
  background: var(--brand);
  color: var(--on-fill);
}

button:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}
</style>
