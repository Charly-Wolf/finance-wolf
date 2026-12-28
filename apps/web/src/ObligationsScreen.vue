<script setup lang="ts">
import type { ObligationListItem, PayObligationRequest } from '@finance-wolf/shared'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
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
  monthLabel,
  shiftPeriod,
  validatePaymentAmounts,
} from './obligations'

const { t, locale } = useI18n()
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
const carlosShare = ref(0)
const danielaShare = ref(0)
const submitting = ref(false)
const formError = ref(false)
const saved = ref(false)
let retryKey: string | undefined
let retryId: string | undefined

const displayLocale = computed(() => (locale.value === 'es' ? 'es-AR' : 'en-US'))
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

function accountLabel(code: string): string {
  if (code.startsWith('C:Galicia:')) return t('obligations.accounts.galicia')
  if (code.startsWith('C:MercadoPago:')) return t('obligations.accounts.mercadoPago')
  if (code.startsWith('P:BancoNacion:')) return t('obligations.accounts.shared')
  if (code.startsWith('D:Unreconciled:')) return t('obligations.accounts.danielaUnreconciled')
  return code
}

function money(minor: number | null, currency: ObligationListItem['currency']): string {
  return minor === null
    ? t('obligations.amountPending')
    : formatMoneyMinor(minor, currency, displayLocale.value)
}

function dueLabel(item: ObligationListItem): string {
  if (item.status === 'paid' || item.status === 'skipped') {
    return t(`obligations.status.${item.status}`)
  }
  return `${t('obligations.due')} ${item.dueDate}`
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
}

watch(period, () => {
  saved.value = false
  return load()
})
onMounted(load)

function openPayment(item: ObligationListItem) {
  selected.value = item
  principal.value = item.expectedMinor === null ? '' : minorToAmountInput(item.expectedMinor)
  interest.value = ''
  extra.value = ''
  carlosShare.value = item.suggestedAllocation?.C ?? 0
  danielaShare.value = item.suggestedAllocation?.D ?? 0
  fundingAccountId.value =
    fundingAccounts.value.find((account) => account.owner === 'P')?.id ??
    fundingAccounts.value[0]?.id ??
    ''
  formError.value = false
  saved.value = false
  retryKey = undefined
  retryId = undefined
}

function closePayment() {
  selected.value = null
  retryKey = undefined
  retryId = undefined
}

async function copyReference(reference: string) {
  await navigator.clipboard.writeText(reference)
}

async function submitPayment() {
  if (!selected.value || !paymentDate.value || !fundingAccountId.value) {
    formError.value = true
    return
  }
  const allocations: PayObligationRequest['allocations'] = [
    { person: 'C', shareMinor: carlosShare.value },
    { person: 'D', shareMinor: danielaShare.value },
  ]
  if (!validatePaymentAmounts(principal.value, interest.value, extra.value, allocations)) {
    formError.value = true
    return
  }

  const requestFields = allocationToRequest({
    principal: principal.value,
    interest: interest.value,
    extra: extra.value,
    C: carlosShare.value,
    D: danielaShare.value,
  })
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
    <header>
      <h2>{{ t('obligations.heading') }}</h2>
      <p>{{ t('obligations.summary', { count: obligations.length, paid: paidCount }) }}</p>
    </header>

    <div class="months" data-testid="obligations-month">
      <button
        v-for="offset in [-1, 0, 1, 2]"
        :key="offset"
        type="button"
        :class="{ selected: period === shiftPeriod(currentPeriod(), offset) }"
        @click="period = shiftPeriod(currentPeriod(), offset)"
      >
        {{ monthLabel(shiftPeriod(currentPeriod(), offset), locale as 'es' | 'en') }}
      </button>
    </div>

    <div class="filters">
      <button
        type="button"
        :class="{ selected: propertyFilter === 'all' }"
        @click="propertyFilter = 'all'"
      >
        {{ t('obligations.all') }}
      </button>
      <button
        v-for="property in properties"
        :key="property.code"
        type="button"
        :class="{ selected: propertyFilter === property.code }"
        @click="propertyFilter = property.code"
      >
        {{ property.name }}
      </button>
      <button type="button" :class="{ selected: pendingOnly }" @click="pendingOnly = !pendingOnly">
        {{ t('obligations.pending') }}
      </button>
    </div>

    <p v-if="loadFailed" class="message error">{{ t('obligations.loadError') }}</p>
    <p v-if="saved" class="message success" role="status">{{ t('obligations.saved') }}</p>

    <section v-for="group in groupedObligations" :key="group.code" class="property-group">
      <h3>{{ group.name }}</h3>
      <button
        v-for="item in group.items"
        :key="item.id"
        type="button"
        class="obligation"
        :data-testid="`open-obligation-${item.id}`"
        @click="openPayment(item)"
      >
        <span class="obligation__main">
          <strong>{{ item.label }}</strong>
          <small> {{ dueLabel(item) }} · {{ money(item.expectedMinor, item.currency) }} </small>
        </span>
        <span :class="['status', item.status]">
          {{ t(`obligations.status.${item.status}`) }}
        </span>
      </button>
      <button
        v-for="item in group.items.filter((entry) => entry.status !== 'paid')"
        :key="`${item.id}-skip`"
        type="button"
        class="skip"
        :data-testid="`skip-obligation-${item.id}`"
        @click.stop="skip(item)"
      >
        {{ item.status === 'skipped' ? t('obligations.undoSkip') : t('obligations.skip') }}
      </button>
    </section>
    <p v-if="!loading && groupedObligations.length === 0" class="empty">
      {{ t('obligations.empty') }}
    </p>

    <form v-if="selected" class="sheet" @submit.prevent="submitPayment">
      <header>
        <div>
          <h3>{{ selected.label }}</h3>
          <p>{{ selected.property.name }} · {{ dueLabel(selected) }}</p>
        </div>
        <button type="button" class="close" @click="closePayment">×</button>
      </header>

      <div class="actions">
        <a
          v-if="selected.biller.portalUrl"
          :href="selected.biller.portalUrl"
          target="_blank"
          rel="noreferrer"
        >
          {{ t('obligations.portal') }} {{ selected.biller.name }}
        </a>
        <button
          v-if="selected.reference"
          type="button"
          data-testid="copy-reference"
          @click="copyReference(selected.reference)"
        >
          {{ t('obligations.copyReference') }}
        </button>
      </div>

      <label>
        <span>{{ t('obligations.principal') }}</span>
        <input v-model="principal" data-testid="pay-principal" inputmode="decimal" required />
      </label>
      <div class="field-row">
        <label>
          <span>{{ t('obligations.interest') }}</span>
          <input v-model="interest" inputmode="decimal" />
        </label>
        <label>
          <span>{{ t('obligations.extra') }}</span>
          <input v-model="extra" inputmode="decimal" />
        </label>
      </div>
      <label>
        <span>{{ t('obligations.paymentDate') }}</span>
        <input v-model="paymentDate" data-testid="pay-date" type="date" required />
      </label>
      <label>
        <span>{{ t('obligations.funding') }}</span>
        <select v-model="fundingAccountId" required>
          <option value="" disabled>{{ t('obligations.select') }}</option>
          <option v-for="account in fundingAccounts" :key="account.id" :value="account.id">
            {{ accountLabel(account.code) }}
          </option>
        </select>
      </label>
      <div class="field-row">
        <label>
          <span>{{ t('obligations.carlosShare') }}</span>
          <input v-model.number="carlosShare" inputmode="numeric" type="number" min="0" required />
        </label>
        <label>
          <span>{{ t('obligations.danielaShare') }}</span>
          <input v-model.number="danielaShare" inputmode="numeric" type="number" min="0" required />
        </label>
      </div>
      <p class="hint">
        {{ t('obligations.sharesHint') }}
      </p>
      <p v-if="formError" class="message error">{{ t('obligations.saveError') }}</p>
      <button class="submit" data-testid="pay-submit" :disabled="submitting">
        {{ submitting ? t('obligations.saving') : t('obligations.confirmPayment') }}
      </button>
    </form>
  </section>
</template>

<style scoped>
.obligations {
  width: min(100%, 560px);
  margin: 0 auto;
  color: #14171c;
}

header h2,
header p,
h3 {
  margin: 0;
}

header p {
  color: var(--muted);
  font-size: 0.85rem;
}

.months,
.filters,
.field-row,
.actions {
  display: flex;
  gap: 8px;
}

.months {
  margin: 16px 0 10px;
  overflow-x: auto;
}

.filters {
  overflow-x: auto;
  margin-bottom: 14px;
}

button,
input,
select,
a {
  font: inherit;
}

button,
a {
  border: 1px solid #e2e5e9;
  border-radius: 11px;
  background: #fff;
  padding: 8px 11px;
  color: #596273;
  text-decoration: none;
  cursor: pointer;
}

button.selected {
  border-color: #0d7a69;
  background: #e3f3ef;
  color: #0b5d50;
}

.property-group {
  margin-top: 14px;
}

.property-group h3 {
  margin: 0 4px 7px;
  color: var(--muted);
  font-size: 0.75rem;
  letter-spacing: 0.04em;
  text-transform: uppercase;
}

.obligation {
  display: flex;
  width: 100%;
  align-items: center;
  justify-content: space-between;
  border-radius: 16px;
  padding: 13px;
  text-align: left;
}

.obligation + .obligation {
  margin-top: 8px;
}

.obligation__main {
  display: flex;
  flex-direction: column;
  gap: 4px;
}

.obligation small,
.hint {
  color: var(--muted);
}

.status {
  border-radius: 999px;
  padding: 5px 8px;
  font-size: 0.75rem;
  font-weight: 700;
}

.paid {
  background: #e7f5ec;
  color: #147537;
}

.overdue {
  background: #fdeaea;
  color: #a31d26;
}

.due-soon,
.open {
  background: #fdf2e1;
  color: #8a4207;
}

.skipped {
  background: #eef0f3;
  color: #596273;
}

.skip {
  width: 100%;
  margin: 5px 0 0;
  border: 0;
  background: transparent;
  font-size: 0.8rem;
}

.message {
  border-radius: 12px;
  padding: 10px 12px;
  font-size: 0.9rem;
}

.error {
  background: #fdeaea;
  color: #a31d26;
}

.success {
  background: #e7f5ec;
  color: #147537;
}

.empty {
  color: var(--muted);
  text-align: center;
}

.sheet {
  display: flex;
  flex-direction: column;
  gap: 13px;
  margin-top: 16px;
  border: 1px solid #e2e5e9;
  border-radius: 20px;
  background: #fff;
  padding: 17px;
  box-shadow: 0 8px 24px rgb(16 24 40 / 10%);
}

.sheet header {
  display: flex;
  justify-content: space-between;
}

.close {
  border: 0;
  font-size: 1.4rem;
}

.actions {
  flex-wrap: wrap;
}

.sheet label {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 5px;
  color: var(--muted);
  font-size: 0.8rem;
  font-weight: 600;
}

.sheet input,
.sheet select {
  min-height: 44px;
  border: 1px solid #e2e5e9;
  border-radius: 12px;
  background: #fff;
  padding: 9px 11px;
  color: #14171c;
}

.hint {
  margin: 0;
  font-size: 0.8rem;
}

.submit {
  border-color: #0d7a69;
  background: #0d7a69;
  padding: 12px;
  color: #fff;
  font-weight: 700;
}
</style>
