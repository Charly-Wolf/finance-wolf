<script setup lang="ts">
import type { ObligationListItem } from '@finance-wolf/shared'
import { computed, nextTick, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from './components/AppIcon.vue'
import {
  fetchAccounts,
  fetchObligations,
  payObligation,
  skipObligation,
  undoSkipObligation,
  type Account,
} from './api'
import { formatMoneyMinor, minorToAmountInput } from './balances'
import {
  allocationToRequest,
  currentPeriod,
  daysUntil,
  monthLabel,
  obligationIcon,
  parseShareMinor,
  paymentIouDelta,
  shiftPeriod,
  shortDate,
  shortMonthLabel,
  todayInBuenosAires,
  validatePaymentAmounts,
} from './obligations'

const emit = defineEmits<{ summary: [{ count: number; paid: number }] }>()
const { t } = useI18n()
const dialog = ref<HTMLFormElement | null>(null)
let opener: HTMLElement | null = null
// A drag that starts in a field and ends on the scrim must not close the sheet.
const pressedScrim = ref(false)
const period = ref(currentPeriod())
const obligations = ref<ObligationListItem[]>([])
const accounts = ref<Account[]>([])
const loading = ref(true)
const loadFailed = ref(false)
const propertyFilter = ref('all')
const pendingOnly = ref(false)
const selected = ref<ObligationListItem | null>(null)
const principal = ref('')
const interest = ref('')
const extra = ref('')
const paymentDate = ref('')
const fundingAccountId = ref('')
const carlosShare = ref('')
const danielaShare = ref('')
const submitting = ref(false)
const formError = ref(false)
const saved = ref(false)
let retryKey: string | undefined
let retryId: string | undefined

const properties = computed(() =>
  [...new Map(obligations.value.map((item) => [item.property.code, item.property])).entries()].map(
    ([code, property]) => ({ code, name: property.name }),
  ),
)
const visibleObligations = computed(() =>
  obligations.value.filter(
    (item) =>
      (propertyFilter.value === 'all' || item.property.code === propertyFilter.value) &&
      (!pendingOnly.value || !['paid', 'skipped'].includes(item.status)),
  ),
)
const groupedObligations = computed(() =>
  properties.value
    .map((property) => ({
      ...property,
      items: visibleObligations.value.filter((item) => item.property.code === property.code),
    }))
    .filter((group) => group.items.length > 0),
)
const fundingAccounts = computed(() =>
  accounts.value.filter(
    (account) =>
      !account.archived &&
      account.kind === 'asset' &&
      account.currency === selected.value?.currency,
  ),
)
const paidCount = computed(() => obligations.value.filter((item) => item.status === 'paid').length)

const paymentFields = computed(() => {
  const C = parseShareMinor(carlosShare.value)
  const D = parseShareMinor(danielaShare.value)
  // An unreadable charge must block the payment, not be left out of it.
  const unreadable = [interest.value, extra.value].some(
    (value) => parseShareMinor(value) === undefined,
  )
  if (C === undefined || D === undefined || unreadable) return undefined
  const fields = allocationToRequest({
    principal: principal.value,
    interest: interest.value,
    extra: extra.value,
    C,
    D,
  })
  return validatePaymentAmounts(principal.value, interest.value, extra.value, fields.allocations)
    ? fields
    : undefined
})
const effectLabel = computed(() => {
  const funding = fundingAccounts.value.find((account) => account.id === fundingAccountId.value)
  if (!funding?.owner || !paymentFields.value) return undefined
  const delta = paymentIouDelta({ ...funding, owner: funding.owner }, paymentFields.value)
  if (delta === undefined) return undefined
  if (delta === 0) return t('obligations.effect.none')
  return t(`obligations.effect.${delta > 0 ? 'danielaOwes' : 'carlosOwes'}`, {
    amount: money(Math.abs(delta), funding.currency),
  })
})

function accountLabel(code: string): string {
  if (code.startsWith('C:Galicia:')) return t('obligations.accounts.galicia')
  if (code.startsWith('C:MercadoPago:')) return t('obligations.accounts.mercadoPago')
  if (code.startsWith('C:BancoNacion:')) return t('obligations.accounts.bancoNacion')
  if (code.startsWith('C:Unreconciled:')) return t('obligations.accounts.carlosUnreconciled')
  if (code.startsWith('P:BancoNacion:')) return t('obligations.accounts.shared')
  if (code.startsWith('D:Unreconciled:')) return t('obligations.accounts.danielaUnreconciled')
  return code
}

function money(minor: number | null, currency: ObligationListItem['currency']): string {
  return minor === null
    ? t('obligations.amountPending')
    : formatMoneyMinor(minor, currency, 'es-AR')
}

const monthOwner = computed(() => {
  const owners = new Set(obligations.value.map((item) => item.responsible))
  return owners.size === 1 ? obligations.value[0]?.responsible : undefined
})

function isResolved(item: ObligationListItem): boolean {
  return item.status === 'paid' || item.status === 'skipped'
}

function dueLabel(item: ObligationListItem): string {
  const key = item.status === 'overdue' ? 'wasDue' : 'due'
  return t(`obligations.${key}`, { date: shortDate(item.dueDate) })
}

function statusLabel(item: ObligationListItem): string {
  if (item.status !== 'due-soon') return t(`obligations.status.${item.status}`)
  const days = daysUntil(item.dueDate, todayInBuenosAires())
  if (days <= 0) return t('obligations.dueToday')
  if (days === 1) return t('obligations.dueTomorrow')
  return t('obligations.dueInDays', { days })
}

async function load() {
  loading.value = true
  loadFailed.value = false
  try {
    ;[obligations.value, accounts.value] = await Promise.all([
      fetchObligations(period.value),
      fetchAccounts(),
    ])
  } catch {
    loadFailed.value = true
  } finally {
    loading.value = false
  }
  if (!loadFailed.value) {
    emit('summary', { count: obligations.value.length, paid: paidCount.value })
  }
}

watch(period, () => {
  saved.value = false
  return load()
})
onMounted(load)

async function openPayment(item: ObligationListItem, event: Event) {
  opener = event.currentTarget as HTMLElement
  selected.value = item
  principal.value = item.expectedMinor === null ? '' : minorToAmountInput(item.expectedMinor)
  interest.value = ''
  extra.value = ''
  const shares = item.suggestedAllocation
  carlosShare.value = shares ? minorToAmountInput(shares.C) : ''
  danielaShare.value = shares ? minorToAmountInput(shares.D) : ''
  paymentDate.value = todayInBuenosAires()
  fundingAccountId.value =
    fundingAccounts.value.find((account) => account.owner === 'P')?.id ??
    fundingAccounts.value[0]?.id ??
    ''
  formError.value = false
  saved.value = false
  retryKey = undefined
  retryId = undefined
  await nextTick()
  dialog.value?.focus()
}

function closePayment() {
  selected.value = null
  retryKey = undefined
  retryId = undefined
  opener?.focus()
}

function trapFocus(event: KeyboardEvent) {
  const controls = [
    ...(dialog.value?.querySelectorAll<HTMLElement>('a[href], button:enabled, input') ?? []),
  ]
  const first = controls[0]
  const last = controls.at(-1)
  const active = document.activeElement
  if (event.shiftKey && (active === first || active === dialog.value)) {
    event.preventDefault()
    last?.focus()
  } else if (!event.shiftKey && active === last) {
    event.preventDefault()
    first?.focus()
  }
}

async function copyReference(reference: string) {
  await navigator.clipboard.writeText(reference)
}

async function submitPayment() {
  if (!selected.value || !paymentDate.value || !fundingAccountId.value) {
    formError.value = true
    return
  }
  const requestFields = paymentFields.value
  if (!requestFields) {
    formError.value = true
    return
  }
  const requestKey = JSON.stringify({
    instanceId: selected.value.id,
    paymentDate: paymentDate.value,
    fundingAccountId: fundingAccountId.value,
    ...requestFields,
  })
  if (retryKey !== requestKey) {
    retryKey = requestKey
    retryId = crypto.randomUUID()
  }

  submitting.value = true
  formError.value = false
  try {
    await payObligation(selected.value.id, {
      id: retryId ?? crypto.randomUUID(),
      date: paymentDate.value,
      fundingAccountId: fundingAccountId.value,
      ...requestFields,
    })
    saved.value = true
    closePayment()
    await load()
  } catch {
    formError.value = true
  } finally {
    submitting.value = false
  }
}

async function skip(item: ObligationListItem) {
  saved.value = false
  try {
    if (item.status === 'skipped') {
      await undoSkipObligation(item.id)
    } else {
      await skipObligation(item.id, { id: crypto.randomUUID() })
    }
    await load()
  } catch {
    loadFailed.value = true
  }
}
</script>

<template>
  <section class="obligations" :aria-busy="loading">
    <h2 class="sr-only">{{ t('obligations.heading') }}</h2>

    <div
      class="months"
      role="group"
      :aria-label="t('obligations.monthsLabel')"
      data-testid="obligations-month"
    >
      <button
        v-for="offset in [-1, 0, 1, 2]"
        :key="offset"
        type="button"
        :aria-pressed="period === shiftPeriod(currentPeriod(), offset)"
        @click="period = shiftPeriod(currentPeriod(), offset)"
      >
        {{ shortMonthLabel(shiftPeriod(currentPeriod(), offset)) }}
        <template v-if="period === shiftPeriod(currentPeriod(), offset)">
          {{ period.slice(0, 4) }}
        </template>
      </button>
    </div>

    <div class="chips" role="group" :aria-label="t('obligations.filtersLabel')">
      <button
        type="button"
        :aria-pressed="propertyFilter === 'all'"
        @click="propertyFilter = 'all'"
      >
        {{ t('obligations.all') }}
      </button>
      <button
        v-for="property in properties"
        :key="property.code"
        type="button"
        :aria-pressed="propertyFilter === property.code"
        @click="propertyFilter = property.code"
      >
        {{ property.name }}
      </button>
      <button type="button" :aria-pressed="pendingOnly" @click="pendingOnly = !pendingOnly">
        {{ t('obligations.pending') }}
      </button>
    </div>

    <p v-if="monthOwner && !loading" class="banner" data-testid="month-owner">
      <AppIcon name="repeat" />
      {{
        t('obligations.monthOwner', {
          month: monthLabel(period),
          name: t(`obligations.people.${monthOwner}`),
        })
      }}
    </p>

    <div v-if="loadFailed" class="message error">
      <span>{{ t('obligations.loadError') }}</span>
      <button type="button" class="retry" @click="load">{{ t('pulse.refresh') }}</button>
    </div>
    <p v-if="saved" class="message success" role="status">{{ t('obligations.saved') }}</p>

    <section v-for="group in groupedObligations" :key="group.code">
      <h3>{{ group.name }}</h3>
      <ul class="card">
        <li v-for="item in group.items" :key="item.id">
          <component
            :is="isResolved(item) ? 'div' : 'button'"
            :type="isResolved(item) ? undefined : 'button'"
            class="obligation"
            :data-testid="`open-obligation-${item.id}`"
            @click="!isResolved(item) && openPayment(item, $event)"
          >
            <span :class="['icon-tile', obligationIcon(item.label)]">
              <AppIcon :name="obligationIcon(item.label)" />
            </span>
            <span class="obligation__main">
              <strong>{{ item.label }}</strong>
              <small>{{ dueLabel(item) }} · {{ money(item.expectedMinor, item.currency) }}</small>
            </span>
            <span :class="['pill', item.status]">
              <AppIcon v-if="item.status === 'paid'" name="check" />
              {{ statusLabel(item) }}
            </span>
          </component>
          <button
            v-if="item.status !== 'paid'"
            type="button"
            class="skip"
            :data-testid="`skip-obligation-${item.id}`"
            @click="skip(item)"
          >
            {{ item.status === 'skipped' ? t('obligations.undoSkip') : t('obligations.skip') }}
          </button>
        </li>
      </ul>
    </section>
    <p v-if="!loading && !loadFailed && groupedObligations.length === 0" class="empty">
      {{ t('obligations.empty') }}
    </p>

    <div
      v-if="selected"
      class="scrim"
      @pointerdown="pressedScrim = $event.target === $event.currentTarget"
      @click.self="pressedScrim && closePayment()"
    >
      <form
        ref="dialog"
        class="sheet"
        role="dialog"
        aria-modal="true"
        aria-labelledby="pay-title"
        tabindex="-1"
        @submit.prevent="submitPayment"
        @keydown.esc="closePayment"
        @keydown.tab="trapFocus"
      >
        <header>
          <span :class="['icon-tile', obligationIcon(selected.label)]">
            <AppIcon :name="obligationIcon(selected.label)" />
          </span>
          <div>
            <h3 id="pay-title">{{ selected.label }}</h3>
            <p>
              {{ selected.property.name }} · {{ monthLabel(selected.period) }} ·
              {{ dueLabel(selected) }}
            </p>
          </div>
          <button
            type="button"
            class="close"
            :aria-label="t('obligations.close')"
            @click="closePayment"
          >
            <AppIcon name="close" />
          </button>
        </header>

        <div class="actions">
          <a
            v-if="selected.biller.portalUrl"
            :href="selected.biller.portalUrl"
            target="_blank"
            rel="noreferrer"
          >
            <AppIcon name="external" />{{ t('obligations.portal') }} {{ selected.biller.name }}
          </a>
          <button
            v-if="selected.reference"
            type="button"
            data-testid="copy-reference"
            :aria-label="t('obligations.copyReferenceValue', { reference: selected.reference })"
            @click="copyReference(selected.reference)"
          >
            <AppIcon name="copy" />{{ selected.reference }}
          </button>
        </div>

        <label class="field">
          <span>{{ t('obligations.principal') }}</span>
          <input
            v-model="principal"
            class="amount"
            data-testid="pay-principal"
            inputmode="decimal"
            required
          />
        </label>
        <div class="field-row">
          <label class="field">
            <span>{{ t('obligations.interest') }}</span>
            <input v-model="interest" data-testid="pay-interest" inputmode="decimal" />
          </label>
          <label class="field">
            <span>{{ t('obligations.extra') }}</span>
            <input v-model="extra" inputmode="decimal" />
          </label>
        </div>
        <label class="field">
          <span>{{ t('obligations.paymentDate') }}</span>
          <input v-model="paymentDate" data-testid="pay-date" type="date" required />
        </label>
        <fieldset>
          <legend>{{ t('obligations.funding') }}</legend>
          <label v-for="account in fundingAccounts" :key="account.id" class="option">
            <input v-model="fundingAccountId" type="radio" name="funding" :value="account.id" />
            <span>{{ accountLabel(account.code) }}</span>
            <small v-if="account.owner">{{
              t(`obligations.accountOwners.${account.owner}`)
            }}</small>
          </label>
        </fieldset>
        <div class="field-row">
          <label class="field">
            <span>{{ t('obligations.carlosShare') }}</span>
            <input v-model="carlosShare" data-testid="pay-share-c" inputmode="decimal" />
          </label>
          <label class="field">
            <span>{{ t('obligations.danielaShare') }}</span>
            <input v-model="danielaShare" data-testid="pay-share-d" inputmode="decimal" />
          </label>
        </div>
        <p class="hint">{{ t('obligations.sharesHint') }}</p>
        <p v-if="effectLabel" class="effect" data-testid="pay-effect" aria-live="polite">
          <AppIcon name="repeat" />{{ effectLabel }}
        </p>
        <p v-if="formError" class="message error" role="alert">{{ t('obligations.saveError') }}</p>
        <button class="submit" data-testid="pay-submit" :disabled="submitting">
          {{ submitting ? t('obligations.saving') : t('obligations.confirmPayment') }}
        </button>
      </form>
    </div>
  </section>
</template>

<style scoped>
.obligations {
  display: flex;
  flex-direction: column;
  gap: 12px;
}

h2,
h3,
p,
ul {
  margin: 0;
  padding: 0;
}

ul {
  list-style: none;
}

.sr-only {
  position: absolute;
  width: 1px;
  height: 1px;
  overflow: hidden;
  clip: rect(0, 0, 0, 0);
  white-space: nowrap;
}

button,
a {
  display: inline-flex;
  align-items: center;
  justify-content: center;
  gap: 6px;
  border: 1px solid var(--line);
  border-radius: 11px;
  background: var(--card);
  padding: 8px 11px;
  color: var(--text);
  font-size: 13px;
  font-weight: 600;
  text-decoration: none;
  cursor: pointer;
}

.months {
  display: flex;
  border-radius: 12px;
  background: #e9ebef;
  padding: 3px;
}

.months button {
  flex: 1;
  border: 0;
  border-radius: 9px;
  background: transparent;
  color: var(--muted);
  min-height: 36px;
  padding: 7px 0;
}

.months button[aria-pressed='true'] {
  background: var(--card);
  color: var(--text);
  box-shadow: var(--shadow);
}

.chips {
  display: flex;
  flex: none;
  gap: 8px;
  overflow-x: auto;
}

.chips button {
  border-radius: 999px;
  color: var(--muted);
  white-space: nowrap;
}

.chips button[aria-pressed='true'] {
  border-color: var(--text);
  background: var(--text);
  color: #fff;
}

.banner {
  display: flex;
  align-items: center;
  gap: 10px;
  border-radius: 14px;
  background: var(--brand-soft);
  padding: 10px 12px;
  color: #0b5d50;
  font-size: 13px;
}

section > h3 {
  margin: 6px 4px 8px;
  color: var(--muted);
  font-size: 12px;
  font-weight: 650;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.card {
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--card);
  padding: 2px 14px;
  box-shadow: var(--shadow);
}

li {
  padding: 4px 0;
}

li + li {
  border-top: 1px solid var(--line);
}

.obligation {
  display: flex;
  width: 100%;
  justify-content: flex-start;
  gap: 12px;
  border: 0;
  background: transparent;
  padding: 7px 0;
  text-align: left;
}

div.obligation {
  cursor: default;
}

.icon-tile {
  display: grid;
  width: 40px;
  height: 40px;
  flex: none;
  place-items: center;
  border-radius: 12px;
}

.zap {
  background: #fef6dc;
  color: #b7791f;
}

.drop {
  background: #e3f1fd;
  color: #1d6fd1;
}

.building {
  background: #ecebfd;
  color: #5b50d6;
}

.landmark {
  background: #fde9e2;
  color: #c2410c;
}

.briefcase {
  background: #eef0f3;
  color: #475467;
}

.obligation__main {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 2px;
  overflow-wrap: anywhere;
}

.obligation__main strong {
  font-size: 15px;
}

.obligation small {
  color: var(--muted);
  font-size: 12.5px;
  font-weight: 400;
  font-variant-numeric: tabular-nums;
}

.pill {
  display: inline-flex;
  align-items: center;
  gap: 5px;
  border-radius: 999px;
  padding: 4px 9px;
  font-size: 12px;
  white-space: nowrap;
}

.pill :deep(.icon),
.actions :deep(.icon) {
  width: 15px;
  height: 15px;
}

.paid {
  background: var(--ok-soft);
  color: var(--ok);
}

.overdue {
  background: var(--bad-soft);
  color: #a31d26;
}

.due-soon {
  background: var(--warn-soft);
  color: #8a4207;
}

.open,
.skipped {
  background: #eef0f3;
  color: #596273;
}

.skip {
  display: flex;
  min-height: 28px;
  margin-left: auto;
  border: 0;
  background: transparent;
  padding: 4px 0;
  color: var(--muted);
  font-size: 12px;
}

.message {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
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

.empty {
  color: var(--muted);
  text-align: center;
}

.scrim {
  position: absolute;
  z-index: 10;
  inset: 0;
  display: flex;
  flex-direction: column;
  justify-content: flex-end;
  background: rgb(15 18 24 / 42%);
}

.sheet {
  display: flex;
  max-height: 94%;
  flex-direction: column;
  gap: 14px;
  overflow-y: auto;
  border-radius: 24px 24px 0 0;
  background: var(--card);
  padding: 18px 18px calc(22px + env(safe-area-inset-bottom));
  box-shadow: 0 -8px 30px rgb(0 0 0 / 12%);
}

.sheet > * {
  flex: none;
}

.sheet header {
  display: flex;
  align-items: center;
  gap: 12px;
}

.sheet header div {
  flex: 1;
  min-width: 0;
}

.sheet h3 {
  font-size: 17px;
}

.sheet header p,
.hint {
  color: var(--muted);
  font-size: 13px;
}

.close {
  min-width: 40px;
  min-height: 40px;
  border: 0;
  color: var(--muted);
}

.actions,
.field-row {
  display: flex;
  flex-wrap: wrap;
  gap: 10px;
}

.field {
  display: flex;
  min-width: 0;
  flex: 1;
  flex-direction: column;
  gap: 6px;
}

.field span,
legend {
  color: var(--muted);
  font-size: 12.5px;
  font-weight: 600;
}

.field input {
  width: 100%;
  min-height: 44px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--card);
  padding: 9px 13px;
  color: var(--text);
  font-size: 15px;
}

.field input.amount {
  font-size: 22px;
  font-weight: 700;
}

.effect {
  display: flex;
  align-items: center;
  gap: 10px;
  border: 1px dashed #d5d9e0;
  border-radius: 14px;
  background: #f7f8fa;
  padding: 12px 13px;
  font-size: 13.5px;
  font-weight: 600;
}

.effect :deep(.icon) {
  color: var(--warn);
}

fieldset {
  display: grid;
  grid-template-columns: 1fr 1fr;
  gap: 8px;
  margin: 0;
  border: 0;
  padding: 0;
}

legend {
  margin-bottom: 6px;
  padding: 0;
}

.option {
  position: relative;
  display: flex;
  flex-direction: column;
  gap: 2px;
  border: 1px solid var(--line);
  border-radius: 13px;
  padding: 10px 11px;
  font-size: 13px;
  font-weight: 600;
  cursor: pointer;
}

.option small {
  color: var(--muted);
  font-weight: 500;
}

.option input {
  position: absolute;
  inset: 0;
  margin: 0;
  opacity: 0;
  cursor: pointer;
}

.option:has(input:checked) {
  border-color: var(--brand);
  background: var(--brand-soft);
  box-shadow: inset 0 0 0 1px var(--brand);
}

.option:has(input:focus-visible) {
  outline: 2px solid var(--brand);
  outline-offset: 2px;
}

.submit {
  border-color: var(--brand);
  border-radius: 14px;
  background: var(--brand);
  padding: 14px;
  color: #fff;
  font-size: 15px;
  font-weight: 700;
}
</style>
