<script setup lang="ts">
import {
  duplicateRange,
  findDuplicate,
  type IouDeltas,
  type ListedTransaction,
  type LiveOpening,
  type PresetTransactionRequest,
  todayInBuenosAires,
} from '@finance-wolf/shared'
import { computed, nextTick, onBeforeUnmount, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import IouEffect from '../../components/IouEffect.vue'
import MovementForm from '../../components/MovementForm.vue'
import UsdPurchaseForm from '../../components/UsdPurchaseForm.vue'
import { useEurInUse } from '../../composables/useEurInUse'
import { useViewer } from '../../composables/useViewer'
import {
  fetchAccounts,
  fetchBalances,
  fetchOpening,
  fetchTransactions,
  isOpeningRefusal,
  type Account,
} from '../../lib/api'
import { buildQuickAddPreset, buildUsdPurchase } from '../../lib/quickAdd'
import { keptEntrySaver, type EntrySaver } from '../../lib/entrySaver'
import type { Prefill } from '../../lib/prefill'
import AutoButton from './AutoButton.vue'
import { readMessage } from './fromMessage'
import MessageSheet from './MessageSheet.vue'
import DuplicateSheet from './DuplicateSheet.vue'
import { useMoreBelow } from './useMoreBelow'

const emit = defineEmits<{ saved: [date: string] }>()
const { t } = useI18n()
const eurInUse = useEurInUse()
const root = ref<HTMLElement | null>(null)
const fields = ref<HTMLElement | null>(null)
const savebar = ref<HTMLElement | null>(null)
const { more, showRest } = useMoreBelow(root, fields, savebar)
const accounts = ref<Account[]>([])
const opening = ref<LiveOpening | null>(null)
/** The tabs. A transfer is rare, so it opens from a link in Gasto and Compra USD instead. */
const tabs = ['expense', 'income', 'usd'] as const
type Kind = (typeof tabs)[number] | 'draw'
/** The icon each kind has in Movimientos. */
const icons = {
  expense: 'trendDown',
  income: 'trendUp',
  usd: 'usd-purchase',
} as const
const kind = ref<Kind>('expense')
const form = ref<InstanceType<typeof MovementForm> | null>(null)
const usdForm = ref<InstanceType<typeof UsdPurchaseForm> | null>(null)
/** Undefined until read, or when it cannot be: the forms then leave a change unworded. */
const debt = ref<IouDeltas>()
const loadingAccounts = ref(true)
const submitting = ref(false)
const loadFailed = ref(false)
type FormError =
  | 'quickAdd.saveError'
  | 'errors.saveUnknown'
  | 'errors.savedBefore'
  | 'errors.savedEarlier'
  | 'errors.beforeCutoff'
  | 'beforeOpening.answer'
  | 'beforeOpening.changed'
const formError = ref<FormError | null>(null)
// Kept here: the form that is off screen cannot be asked.
const movementDirty = ref(false)
const usdDirty = ref(false)
const shownForm = () => (kind.value === 'usd' ? usdForm.value : form.value)
const effect = computed(() => shownForm()?.effect)
// One per form: saving on one side must not forget an unclear save on the other.
const movementSaver = keptEntrySaver('movement')
const usdSaver = keptEntrySaver('usd')
/** With a try left unclear by an earlier visit to this screen. */
const inherited = new Set([movementSaver, usdSaver].filter((saver) => saver.pending()))
/** With an earlier try that the user was told is stored. */
const told = new Set<typeof movementSaver>()
/** The last save ended without a clear answer. */
const unclear = ref(false)

/** Says that what was left unclear by an earlier visit is stored. */
async function settleInherited() {
  for (const saver of inherited) {
    if (!(await saver.settle())) continue
    inherited.delete(saver)
    void loadDebt()
    // What is being saved meanwhile has its own answer.
    if (!submitting.value) formError.value ??= 'errors.savedBefore'
  }
}

onBeforeUnmount(() => told.forEach((saver) => saver.reset()))

async function loadDebt() {
  try {
    const now: IouDeltas = { ARS: 0, USD: 0, EUR: 0 }
    for (const { currency, minor } of (await fetchBalances()).iou) now[currency] = minor
    debt.value = now
  } catch {
    debt.value = undefined
  }
}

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
  void loadDebt()
  void settleInherited()
  try {
    accounts.value = await fetchAccounts()
  } catch {
    loadFailed.value = true
  } finally {
    loadingAccounts.value = false
  }
})

const { me } = useViewer()
const writing = ref(false)
/** Kept while the screen is open, so a text that was not understood is not lost. */
const message = ref('')
const unread = ref(false)
const prefill = ref<Prefill>()
/** Each message that fills a form mounts that form again. */
const filled = ref({ movement: 0, usd: 0 })

function openMessage() {
  if (!submitting.value) writing.value = true
}

function complete() {
  const found = readMessage(message.value, todayInBuenosAires(), me.value, accounts.value)
  unread.value = !found
  if (!found) return
  prefill.value = found
  filled.value[found.kind === 'usd' ? 'usd' : 'movement'] += 1
  show(found.kind)
  writing.value = false
}

function show(next: Kind) {
  kind.value = next
  formError.value = null
}

/** The button that was tapped goes away, so the focus moves to what it led to. */
async function goTo(next: 'usd' | 'draw') {
  show(next)
  await nextTick()
  const reached = next === 'usd' ? 'kind-usd' : 'transfer-title'
  root.value?.querySelector<HTMLElement>(`[data-testid="${reached}"]`)?.focus()
}

/** The form on screen, and how to build its request once it has an ID. */
function reading() {
  if (kind.value === 'usd') {
    const current = usdForm.value
    const values = current?.read()
    if (!current || !values) return undefined
    return {
      form: current,
      saver: usdSaver,
      values,
      build: (id: string) => buildUsdPurchase({ ...values, id }),
    }
  }
  const current = form.value
  const values = current?.read()
  if (!current || !values) return undefined
  return {
    form: current,
    saver: movementSaver,
    values,
    build: (id: string) => buildQuickAddPreset({ ...values, id }),
  }
}

type Reading = NonNullable<ReturnType<typeof reading>>
/** The stored entry that the one being saved looks like, until the user says which it is. */
const duplicate = ref<{ entry: ListedTransaction; current: Reading }>()

/** Undefined too when it cannot be checked: the entry is then saved as usual. */
async function lookForDuplicate(
  request: PresetTransactionRequest,
  saver: EntrySaver,
): Promise<ListedTransaction | undefined> {
  const ownId = saver.pendingId()
  try {
    const { from, to } = duplicateRange(request.date)
    const entries = await fetchTransactions(from, to, AbortSignal.timeout(5_000))
    return findDuplicate(request, entries, ownId)
  } catch {
    return undefined
  }
}

async function submit() {
  formError.value = null

  const current = reading()
  if (!current) {
    const shown = shownForm()
    // A missing field says so itself.
    if (!shown?.showErrors()) {
      formError.value = shown?.unanswered ? 'beforeOpening.answer' : 'quickAdd.saveError'
    }
    return
  }

  submitting.value = true
  // A retry was already asked about, and it may be stored: "do not save" could not promise that.
  const entry = current.saver.retries(current.build)
    ? undefined
    : await lookForDuplicate(current.build(''), current.saver)
  if (entry) {
    duplicate.value = { entry, current }
    submitting.value = false
  } else await save(current)
}

const submitButton = ref<HTMLButtonElement | null>(null)

/** Nothing is stored: the form stays, with the focus back in it. */
async function keepForm() {
  duplicate.value = undefined
  await nextTick()
  submitButton.value?.focus()
}

function saveAnyway() {
  const current = duplicate.value?.current
  duplicate.value = undefined
  if (current) void save(current)
}

async function save(current: Reading) {
  submitting.value = true
  try {
    const outcome = await current.saver.save(current.build)
    unclear.value = outcome === 'unknown'
    if (outcome === 'saved') emit('saved', current.values.date)
    else if (outcome === 'failed') formError.value = 'quickAdd.saveError'
    else if (outcome === 'unknown') formError.value = 'errors.saveUnknown'
    else if (inherited.delete(current.saver)) {
      // Another entry, not a change: it can be saved now.
      current.saver.reset()
      formError.value = 'errors.savedBefore'
    } else {
      told.add(current.saver)
      formError.value = 'errors.savedEarlier'
    }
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
    // Whatever the answer, it may be stored: the next change starts from the debt as it is now.
    void loadDebt()
    submitting.value = false
  }
}

defineExpose({
  /** Something would be lost by leaving. */
  dirty: computed(() => movementDirty.value || usdDirty.value),
  busy: submitting,
  /** Nobody knows whether it is stored. */
  unclear,
})
</script>

<template>
  <section ref="root" class="quick-add" :aria-busy="loadingAccounts">
    <form class="quick-add__form" novalidate @submit.prevent="submit">
      <div class="kind" role="group" :aria-label="t('quickAdd.kind.label')">
        <button
          v-for="option in tabs"
          :key="option"
          type="button"
          :data-testid="`kind-${option}`"
          :class="[option, { selected: kind === option }]"
          :aria-pressed="kind === option"
          :disabled="submitting"
          @click="show(option)"
        >
          <AppIcon :name="icons[option]" />
          {{ t(`quickAdd.kind.${option}`) }}
        </button>
      </div>
      <button
        v-if="kind === 'expense' || kind === 'usd'"
        type="button"
        class="to-transfer"
        data-testid="kind-draw"
        :disabled="submitting"
        @click="goTo('draw')"
      >
        <AppIcon name="swap" />
        <span>{{ t('quickAdd.toTransfer') }}</span>
        <AppIcon name="chevron" />
      </button>
      <div v-else-if="kind === 'draw'" class="transfer">
        <h2 data-testid="transfer-title" tabindex="-1">
          <AppIcon name="swap" />{{ t('quickAdd.kind.draw') }}
        </h2>
        <p data-testid="transfer-note">
          {{ t('quickAdd.transferNote') }}
          <button type="button" data-testid="go-to-usd" :disabled="submitting" @click="goTo('usd')">
            {{ t('quickAdd.kind.usd') }}</button>.
        </p>
      </div>
      <p v-if="prefill?.kind === kind" class="filled" role="status">
        <AppIcon name="stars" />
        <span
          >{{ t('message.filled') }} <strong>{{ t('message.notSaved') }}</strong></span
        >
      </p>
      <!-- Kept alive so switching keeps what was typed; hidden required fields would block saving. -->
      <!-- Locked while saving: what is sent was read when the button was tapped. -->
      <div ref="fields" data-testid="quick-add-fields" :inert="submitting">
        <KeepAlive>
          <UsdPurchaseForm
            v-if="kind === 'usd'"
            :key="`usd-${filled.usd}`"
            ref="usdForm"
            :prefill="prefill?.kind === 'usd' ? prefill : undefined"
            effect-outside
            :accounts="accounts"
            :opening="opening"
            :debt="debt"
            @dirty="usdDirty = $event"
          />
          <MovementForm
            v-else
            :key="`movement-${filled.movement}`"
            ref="form"
            :prefill="prefill && prefill.kind !== 'usd' ? prefill : undefined"
            effect-outside
            :accounts="accounts"
            :kind="kind"
            :show-eur="eurInUse"
            :opening="opening"
            :debt="debt"
            @dirty="movementDirty = $event"
          />
        </KeepAlive>
      </div>
      <div ref="savebar" :class="['savebar', { more }]">
        <button
          v-if="more"
          type="button"
          class="more-below"
          data-testid="more-below"
          :aria-label="t('quickAdd.moreBelow')"
          @click="showRest"
        >
          <AppIcon name="chevronsDown" />
        </button>
        <IouEffect
          v-if="effect"
          icon="scale"
          :data-testid="kind === 'usd' ? 'usd-effect' : 'quick-add-effect'"
        >
          {{ effect }}
        </IouEffect>
        <p v-if="loadFailed" class="message error">{{ t('quickAdd.loadError') }}</p>
        <p v-if="formError" class="message error">{{ t(formError) }}</p>

        <div class="actions">
          <AutoButton
            :label="t('message.open')"
            :caption="t('message.caption')"
            @click="openMessage"
          />
          <!-- Without accounts the browser's required check would swallow the click silently. -->
          <button
            ref="submitButton"
            class="submit"
            data-testid="quick-add-submit"
            :class="{ blocked: kind === 'usd' && usdForm?.blocked }"
            :disabled="loadingAccounts || submitting || (kind === 'usd' && usdForm?.blocked)"
          >
            {{ submitting ? t('quickAdd.saving') : t('quickAdd.save') }}
          </button>
        </div>
      </div>
    </form>
    <MessageSheet
      v-if="writing"
      v-model="message"
      :ready="!loadingAccounts && !loadFailed"
      :unread="unread"
      @edit="unread = false"
      @complete="complete"
      @close="writing = false"
    />
    <DuplicateSheet
      v-if="duplicate"
      :entry="duplicate.entry"
      :date="duplicate.current.values.date"
      :accounts="accounts"
      @keep="keepForm"
      @save="saveAnyway"
    />
  </section>
</template>

<style scoped>
/* The screen scrolls under the save bar, which rests on the bottom navigation: the 20px are
   what the container leaves above it. */
.quick-add {
  display: flex;
  width: min(100%, 560px);
  min-height: calc(100% + 20px - env(safe-area-inset-bottom));
  flex-direction: column;
  margin: 0 auto calc(env(safe-area-inset-bottom) - 20px);
  color: var(--text);
}

.filled {
  display: flex;
  align-items: center;
  gap: 8px;
  margin: 0;
  border: 1px dashed var(--line-strong);
  border-radius: var(--radius-panel);
  background: var(--card);
  padding: 10px 12px;
  font-size: var(--font-m);
}

.filled .icon {
  flex: none;
  color: var(--logo-violet);
}

.savebar {
  position: sticky;
  bottom: calc(env(safe-area-inset-bottom) - 20px);
  display: flex;
  flex-direction: column;
  gap: 8px;
  margin: auto -16px 0;
  border-top: 1px solid var(--line);
  background: var(--bg);
  padding: 8px 16px 10px;
}

/* What is still below fades into the bar. */
.savebar.more::before {
  content: '';
  position: absolute;
  right: 0;
  bottom: 100%;
  left: 0;
  height: 56px;
  background: linear-gradient(transparent, var(--bg));
  pointer-events: none;
}

/* Over the edge of the bar, on the right, where the thumb is. */
.more-below {
  position: absolute;
  z-index: 1;
  right: 24px;
  bottom: calc(100% - 18px);
  display: grid;
  width: 44px;
  height: 44px;
  place-items: center;
  border: 2px solid var(--brand);
  border-radius: 50%;
  background: var(--card);
  color: var(--brand);
  padding: 0;
  box-shadow: var(--shadow);
}

.more-below .icon {
  animation: more-below-bob 1.2s ease-in-out infinite;
}

@keyframes more-below-bob {
  50% {
    transform: translateY(4px);
  }
}

@media (prefers-reduced-motion: reduce) {
  .more-below .icon {
    animation: none;
  }
}

.actions {
  display: flex;
  gap: 8px;
}

.savebar :deep(.effect) {
  background: var(--card);
  padding: 8px 12px;
}

/* A field that takes the focus is not left behind the bar. */
.quick-add :deep(:is(input, select, button, fieldset)) {
  scroll-margin-bottom: 150px;
}

.quick-add__form {
  flex: 1;
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.kind {
  display: flex;
  padding: 3px;
  border-radius: var(--radius-control);
  background: var(--neutral-soft);
}

.kind button {
  position: relative;
  display: flex;
  flex: 1 1 auto;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  min-height: 38px;
  padding: 7px 4px;
  border: 0;
  border-radius: var(--radius-control);
  background: transparent;
  color: var(--muted);
  font-size: var(--font-m);
  font-weight: 600;
  white-space: nowrap;
}

/* All the same height, so that the names line up. */
.kind .icon {
  width: 18px;
  height: 18px;
  margin: 1px 0;
}

.kind .drawing {
  width: 24px;
  height: 24px;
  margin: -2px 0;
}

.kind .expense .icon {
  color: var(--bad-text);
}

.kind .income .icon {
  color: var(--ok);
}

/* A short rule between neighbours; the chosen one is set apart by its own white. */
.kind button + button::before {
  content: '';
  position: absolute;
  top: calc(50% - 8px);
  left: -1px;
  width: 2px;
  height: 16px;
  border-radius: 1px;
  background: var(--line-strong);
}

.kind button.selected {
  background: var(--card);
  color: var(--text);
  box-shadow: var(--shadow);
}

.kind button.selected::before,
.kind button.selected + button::before {
  display: none;
}

button {
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--card);
  color: var(--text);
  font: inherit;
  cursor: pointer;
}

button:disabled {
  cursor: wait;
  opacity: 0.7;
}

.to-transfer {
  display: flex;
  min-height: 44px;
  align-items: center;
  gap: 8px;
  margin: -6px 0;
  border: 0;
  background: none;
  padding: 0;
  color: var(--brand);
  font-size: var(--font-m);
  font-weight: 700;
  text-align: left;
}

.to-transfer span {
  flex: 1;
}

.to-transfer .icon {
  width: 16px;
  height: 16px;
  color: var(--muted);
}

.transfer {
  text-align: center;
}

.transfer h2 {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
  margin: 0 0 4px;
  outline: none;
  font-size: var(--font-l);
  font-weight: 700;
}

.transfer p {
  margin: 0;
  color: var(--muted);
  font-size: var(--font-m);
}

/* Inside a sentence: taller to tap than it looks. */
.transfer p button {
  margin: -14px -4px;
  border: 0;
  background: none;
  padding: 14px 4px;
  color: var(--brand);
  font-size: inherit;
  font-weight: 700;
}

.submit.blocked {
  cursor: not-allowed;
}

.message {
  margin: 0;
  border-radius: var(--radius-control);
  padding: 10px 12px;
  font-size: var(--font-l);
}

.error {
  background: var(--bad-soft);
  color: var(--bad-text);
}

.submit {
  flex: 1;
  border-color: var(--brand);
  border-radius: var(--radius-panel);
  background: var(--brand);
  padding: 14px;
  color: var(--on-fill);
  font-size: var(--font-l);
  font-weight: 700;
}
</style>
