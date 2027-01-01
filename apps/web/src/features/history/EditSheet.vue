<script setup lang="ts">
import type { IouDeltas, LiveOpening } from '@finance-wolf/shared'
import { computed, nextTick, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import BottomSheet from '../../components/BottomSheet.vue'
import DiscardSheet from '../../components/DiscardSheet.vue'
import MovementForm from '../../components/MovementForm.vue'
import UsdPurchaseForm from '../../components/UsdPurchaseForm.vue'
import { useEurInUse } from '../../composables/useEurInUse'
import type { Account } from '../../lib/api'
import type { EntryValues } from '../../lib/quickAdd'
import type { OpeningRefusal } from './history'

// Mounted once per opening, so the form starts from the entry each time.
const props = defineProps<{
  initial: EntryValues
  accounts: Account[]
  /** The debt without this entry. */
  debt: IouDeltas
  submitting: boolean
  failed: boolean
  opening?: LiveOpening | null | undefined
  /** Why the opening refused the last save. */
  refusal?: OpeningRefusal | null
}>()
const emit = defineEmits<{ close: []; submit: [values: EntryValues] }>()
const { t } = useI18n()
const eurInUse = useEurInUse()
const form = ref<InstanceType<typeof MovementForm | typeof UsdPurchaseForm> | null>(null)
/** The purchase form says itself which account is missing. */
const blocked = computed(() => !!form.value && 'blocked' in form.value && form.value.blocked)
const invalid = ref<'fields' | 'history.editIncomplete' | 'beforeOpening.answer' | null>(null)

/** The form as it opened. */
let opened: string | undefined
const asking = ref(false)
let focused: Element | null = null
onMounted(() => (opened = form.value?.snapshot()))

function close() {
  if (props.submitting) return
  if (form.value?.snapshot() === opened) emit('close')
  else {
    focused = document.activeElement
    asking.value = true
  }
}

/** Gives the focus back, or Escape and Tab would act on the page behind. */
function keep() {
  asking.value = false
  void nextTick(() => (focused as HTMLElement | null)?.focus())
}

function submit() {
  const values = form.value?.read()
  // A missing field says so itself.
  const marked = !values && form.value?.showErrors()
  // `fields` also hides what an earlier try ended with.
  invalid.value = values
    ? null
    : marked
      ? 'fields'
      : form.value?.unanswered
        ? 'beforeOpening.answer'
        : 'history.editIncomplete'
  if (values) emit('submit', values)
}

defineExpose({
  askAgain: () => form.value?.askAgain(),
  unanswered: () => !!form.value?.unanswered,
})
</script>

<template>
  <BottomSheet
    novalidate
    labelledby="edit-title"
    :busy="submitting"
    @close="close"
    @submit="submit"
  >
    <div class="heading">
      <h3 id="edit-title">{{ t('history.editTitle') }}</h3>
      <button type="button" class="close" :aria-label="t('history.close')" @click="close">
        <AppIcon name="close" />
      </button>
    </div>
    <p class="hint">{{ t('history.editHint') }}</p>
    <UsdPurchaseForm
      v-if="'owner' in initial"
      ref="form"
      :accounts="accounts"
      :initial="initial"
      :debt="debt"
      :opening="opening"
    />
    <MovementForm
      v-else
      ref="form"
      :accounts="accounts"
      :initial="initial"
      :debt="debt"
      :show-eur="eurInUse"
      :opening="opening"
    />
    <template v-if="invalid === 'fields'" />
    <p v-else-if="invalid" class="error" role="alert">{{ t(invalid) }}</p>
    <p v-else-if="refusal" class="error" role="alert">{{ t(refusal) }}</p>
    <p v-else-if="failed" class="error" role="alert">{{ t('history.editError') }}</p>
    <button class="confirm" data-testid="edit-submit" :disabled="submitting || blocked">
      {{ submitting ? t('history.saving') : t('history.save') }}
    </button>
    <button
      type="button"
      class="cancel"
      data-testid="edit-cancel"
      :disabled="submitting"
      @click="close"
    >
      {{ t('history.cancel') }}
    </button>
  </BottomSheet>
  <DiscardSheet v-if="asking" edit :unclear="failed" @keep="keep" @discard="emit('close')" />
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
  width: 40px;
  height: 40px;
  align-items: center;
  justify-content: center;
  border: 0;
  border-radius: 50%;
  background: transparent;
  color: var(--muted);
}

.hint {
  color: var(--muted);
  font-size: var(--font-m);
}

.error {
  border-radius: var(--radius-control);
  background: var(--bad-soft);
  padding: 10px 12px;
  color: var(--bad-text);
  font-size: var(--font-l);
}

.confirm,
.cancel {
  border: 1px solid var(--line);
  border-radius: var(--radius-panel);
  background: var(--card);
  padding: 14px;
  color: var(--text);
  font: inherit;
  font-size: var(--font-l);
  font-weight: 700;
}

.confirm:disabled {
  cursor: not-allowed;
  opacity: 0.5;
}

.confirm {
  border-color: var(--brand);
  background: var(--brand);
  color: var(--on-fill);
}
</style>
