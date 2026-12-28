<script setup lang="ts">
import type { Currency } from '@finance-wolf/shared'
import { computed, ref, watch, type Ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { accountKey } from '../lib/accounts'
import type { Account } from '../lib/api'
import { todayInBuenosAires } from '../lib/dates'
import { presetIouDelta } from '../lib/iouEffect'
import { formatMoney, minorToAmountInput, parseAmountMinor } from '../lib/money'
import type { MovementValues, QuickAddPreset } from '../lib/quickAdd'
import AccountTiles from './AccountTiles.vue'
import IouEffect from './IouEffect.vue'

// `initial` is read once: mount the form again to edit another movement.
const props = defineProps<{ accounts: Account[]; initial?: MovementValues | undefined }>()
const { t } = useI18n()
const currencies: Currency[] = ['ARS', 'USD', 'EUR']
const presets: QuickAddPreset[] = ['mine', 'hers', 'shared', 'pool-to-me', 'pool-to-her']

const initial = props.initial
const transfer = initial && 'poolAccountId' in initial ? initial : undefined
const expense = initial && 'fundingAccountId' in initial ? initial : undefined
const income = initial && 'receivingAccountId' in initial ? initial : undefined

const currency = ref<Currency>(initial?.currency ?? 'ARS')
const preset = ref<QuickAddPreset>(initial?.preset ?? 'shared')
const amount = ref(initial ? minorToAmountInput(initial.amountMinor) : '')
const description = ref(initial?.description ?? '')
const date = ref(initial?.date ?? todayInBuenosAires())
const fundingAccountId = ref(expense?.fundingAccountId ?? '')
const categoryAccountId = ref(expense?.categoryAccountId ?? '')
const poolAccountId = ref(transfer?.poolAccountId ?? '')
const recipientAccountId = ref(transfer?.recipientAccountId ?? '')
const receivingAccountId = ref(income?.receivingAccountId ?? '')
const incomeAccountId = ref(income?.incomeAccountId ?? '')

const isIncome = computed(() => preset.value === 'shared-income')
// A new income is always in pesos; the currency picked for an expense is kept for later.
const activeCurrency = computed<Currency>(() =>
  isIncome.value ? (income?.currency ?? 'ARS') : currency.value,
)
let expensePreset: QuickAddPreset = 'shared'

function setIncome(next: boolean) {
  if (next === isIncome.value) return
  if (next) expensePreset = preset.value
  preset.value = next ? 'shared-income' : expensePreset
}

const isPoolTransfer = computed(
  () => preset.value === 'pool-to-me' || preset.value === 'pool-to-her',
)
const eligibleAccounts = computed(() =>
  props.accounts.filter(
    (account) => !account.archived && account.currency === activeCurrency.value,
  ),
)
const categoryAccounts = computed(() =>
  eligibleAccounts.value.filter((account) => account.kind === 'expense'),
)
// Only income that belongs to both: the household's own concepts.
const incomeAccounts = computed(() =>
  eligibleAccounts.value.filter(
    (account) => account.kind === 'income' && account.code.startsWith('P:'),
  ),
)
const fundingAccounts = computed(() =>
  eligibleAccounts.value.filter((account) => account.kind === 'asset'),
)
const poolAccounts = computed(() =>
  fundingAccounts.value.filter((account) => account.owner === 'P'),
)
const recipientAccounts = computed(() =>
  fundingAccounts.value.filter(
    (account) => account.owner === (preset.value === 'pool-to-me' ? 'C' : 'D'),
  ),
)

function preferredFundingOwner(): 'C' | 'D' | 'P' {
  if (preset.value === 'mine') return 'C'
  if (preset.value === 'hers') return 'D'
  return 'P'
}

function selectDefaults() {
  categoryAccountId.value = categoryAccounts.value[0]?.id ?? ''
  fundingAccountId.value =
    fundingAccounts.value.find((account) => account.owner === preferredFundingOwner())?.id ??
    fundingAccounts.value[0]?.id ??
    ''
  poolAccountId.value = poolAccounts.value[0]?.id ?? ''
  recipientAccountId.value = recipientAccounts.value[0]?.id ?? ''
  receivingAccountId.value = defaultReceivingId()
  incomeAccountId.value = defaultConceptId()
}

function defaultReceivingId() {
  const pool = fundingAccounts.value.find((account) => account.owner === 'P')
  return (pool ?? fundingAccounts.value[0])?.id ?? ''
}

function defaultConceptId() {
  const rent = incomeAccounts.value.find((account) => account.code.startsWith('P:Rent'))
  return (rent ?? incomeAccounts.value[0])?.id ?? ''
}

/** Switching the kind must not undo a choice: only what is blank or no longer fits gets a default. */
function fillMissing() {
  const fill = (selected: Ref<string>, options: Account[], fallback: () => string) => {
    if (!options.some((account) => account.id === selected.value)) selected.value = fallback()
  }
  if (isIncome.value) {
    fill(receivingAccountId, fundingAccounts.value, defaultReceivingId)
    fill(incomeAccountId, incomeAccounts.value, defaultConceptId)
  } else if (isPoolTransfer.value) {
    fill(poolAccountId, poolAccounts.value, () => poolAccounts.value[0]?.id ?? '')
    fill(recipientAccountId, recipientAccounts.value, () => recipientAccounts.value[0]?.id ?? '')
  } else {
    fill(categoryAccountId, categoryAccounts.value, () => categoryAccounts.value[0]?.id ?? '')
    fill(fundingAccountId, fundingAccounts.value, defaultReceivingId)
  }
}

/** When editing, defaults would silently change the entry: blank what no longer fits instead. */
function keepValid() {
  const keep = (selected: Ref<string>, options: Account[]) => {
    if (!options.some((account) => account.id === selected.value)) selected.value = ''
  }
  // Only the fields on screen, so switching back and forth keeps the hidden ones.
  if (isIncome.value) {
    keep(receivingAccountId, fundingAccounts.value)
    keep(incomeAccountId, incomeAccounts.value)
  } else if (isPoolTransfer.value) {
    keep(poolAccountId, poolAccounts.value)
    keep(recipientAccountId, recipientAccounts.value)
  } else {
    keep(categoryAccountId, categoryAccounts.value)
    keep(fundingAccountId, fundingAccounts.value)
  }
}

function isArchived(id: string | undefined): boolean {
  return props.accounts.some((account) => account.id === id && account.archived)
}

/** A field on screen is blank because the account the entry used there is archived. */
const needsAccount = computed(() => {
  const fields = isIncome.value
    ? [
        [income?.receivingAccountId, receivingAccountId.value],
        [income?.incomeAccountId, incomeAccountId.value],
      ]
    : isPoolTransfer.value
      ? [
          [transfer?.poolAccountId, poolAccountId.value],
          [transfer?.recipientAccountId, recipientAccountId.value],
        ]
      : [
          [expense?.fundingAccountId, fundingAccountId.value],
          [expense?.categoryAccountId, categoryAccountId.value],
        ]
  return fields.some(([original, selected]) => !selected && isArchived(original))
})

watch([activeCurrency, preset], ([, next], [, previous]) => {
  if (initial) return keepValid()
  const kindChanged = (next === 'shared-income') !== (previous === 'shared-income')
  return kindChanged ? fillMissing() : selectDefaults()
})
// Accounts may arrive after the form is shown.
watch(() => props.accounts, initial ? keepValid : selectDefaults, { immediate: true })

function accountLabel(account: Account): string {
  const key = accountKey(account.code)
  if (account.code.startsWith('D:') && key !== 'danielaBancoNacion') {
    return t('quickAdd.accounts.daniela')
  }
  // Quick add has no name for Carlos's unreconciled account.
  return key && key !== 'carlosUnreconciled' ? t(`quickAdd.accounts.${key}`) : account.code
}

function incomeLabel(account: Account): string {
  if (account.code === 'P:Rent-Ezeiza2') return t('quickAdd.incomeConcepts.rentEzeiza2')
  if (account.code === 'P:Pension') return t('quickAdd.incomeConcepts.pension')
  return account.code
}

function tiles(list: Account[]) {
  return list.map((account) => ({ id: account.id, label: accountLabel(account) }))
}

/** The preset and its accounts, whether or not all of them are chosen yet. */
function selection() {
  if (preset.value === 'shared-income') {
    return {
      preset: preset.value,
      receivingAccountId: receivingAccountId.value,
      incomeAccountId: incomeAccountId.value,
    }
  }
  if (preset.value === 'pool-to-me' || preset.value === 'pool-to-her') {
    return {
      preset: preset.value,
      poolAccountId: poolAccountId.value,
      recipientAccountId: recipientAccountId.value,
    }
  }
  return {
    preset: preset.value,
    fundingAccountId: fundingAccountId.value,
    categoryAccountId: categoryAccountId.value,
  }
}

const effectLabel = computed(() => {
  const amountMinor = parseAmountMinor(amount.value)
  if (amountMinor === undefined) return undefined
  const delta = presetIouDelta(
    { ...selection(), amountMinor, currency: activeCurrency.value },
    props.accounts,
  )
  if (delta === undefined) return undefined
  if (delta === 0) return t('quickAdd.effect.none')
  return t(`quickAdd.effect.${delta > 0 ? 'danielaOwes' : 'carlosOwes'}`, {
    amount: formatMoney(Math.abs(delta), activeCurrency.value),
  })
})

/** The values as typed, or undefined while something is missing or invalid. */
function read(): MovementValues | undefined {
  const amountMinor = parseAmountMinor(amount.value)
  const common = {
    date: date.value,
    description: description.value.trim(),
    currency: activeCurrency.value,
  }
  if (amountMinor === undefined || !common.date || !common.description) return undefined

  const chosen = selection()
  // Every remaining value is an account ID, blank until one is chosen.
  if (Object.values(chosen).some((value) => !value)) return undefined
  return { ...common, amountMinor, ...chosen }
}

/** Ready for the next movement; date, preset and accounts stay. */
function clear() {
  amount.value = ''
  description.value = ''
}

defineExpose({ read, clear })
</script>

<template>
  <div class="movement">
    <!-- A correction keeps its kind: to change it, void the entry and record it again. -->
    <div v-if="!initial" class="segmented kind" role="group" :aria-label="t('quickAdd.kind.label')">
      <button
        type="button"
        data-testid="kind-expense"
        :class="{ selected: !isIncome }"
        :aria-pressed="!isIncome"
        @click="setIncome(false)"
      >
        {{ t('quickAdd.kind.expense') }}
      </button>
      <button
        type="button"
        data-testid="kind-income"
        :class="{ selected: isIncome }"
        :aria-pressed="isIncome"
        @click="setIncome(true)"
      >
        {{ t('quickAdd.kind.income') }}
      </button>
    </div>

    <div v-if="!isIncome" class="segmented" role="group" aria-label="currency">
      <button
        v-for="code in currencies"
        :key="code"
        type="button"
        :class="{ selected: currency === code }"
        :aria-pressed="currency === code"
        @click="currency = code"
      >
        {{ code }}
      </button>
    </div>

    <label class="amount-field">
      <span>{{ t('quickAdd.amount') }}</span>
      <span class="amount-field__value">
        <span>{{ activeCurrency === 'USD' ? 'US$' : activeCurrency === 'EUR' ? '€' : '$' }}</span>
        <input
          v-model="amount"
          :style="{ width: `${Math.max(amount.length, 4) + 0.5}ch` }"
          placeholder="0,00"
          data-testid="quick-add-amount"
          inputmode="decimal"
          autocomplete="off"
          required
        />
      </span>
    </label>

    <label class="field">
      <span>{{ t('quickAdd.description') }}</span>
      <input
        v-model="description"
        data-testid="quick-add-description"
        autocomplete="off"
        required
      />
    </label>

    <div class="field-row">
      <label class="field">
        <span>{{ t('quickAdd.date') }}</span>
        <input v-model="date" data-testid="quick-add-date" type="date" required />
      </label>
      <label v-if="!isPoolTransfer && !isIncome" class="field">
        <span>{{ t('quickAdd.category') }}</span>
        <select v-model="categoryAccountId" data-testid="quick-add-category" required>
          <option value="" disabled>{{ t('quickAdd.select') }}</option>
          <option v-for="account in categoryAccounts" :key="account.id" :value="account.id">
            {{ accountLabel(account) }}
          </option>
        </select>
      </label>
    </div>

    <template v-if="isIncome">
      <label class="field">
        <span>{{ t('quickAdd.concept') }}</span>
        <select v-model="incomeAccountId" data-testid="quick-add-concept" required>
          <option value="" disabled>{{ t('quickAdd.select') }}</option>
          <option v-for="account in incomeAccounts" :key="account.id" :value="account.id">
            {{ incomeLabel(account) }}
          </option>
        </select>
      </label>
      <AccountTiles
        v-model="receivingAccountId"
        name="quick-add-receiving"
        :legend="t('quickAdd.receiving')"
        :options="tiles(fundingAccounts)"
      />
      <p class="note">{{ t('quickAdd.incomeSplit') }}</p>
    </template>

    <fieldset v-if="!isIncome" class="presets">
      <legend>{{ t('quickAdd.forWhom') }}</legend>
      <div class="preset-grid">
        <button
          v-for="option in presets"
          :key="option"
          type="button"
          :data-testid="`preset-${option}`"
          :class="{ selected: preset === option }"
          :aria-pressed="preset === option"
          @click="preset = option"
        >
          <strong>{{ t(`quickAdd.presets.${option}`) }}</strong>
          <small>{{ t(`quickAdd.presetDetails.${option}`) }}</small>
        </button>
      </div>
    </fieldset>

    <AccountTiles
      v-if="!isPoolTransfer && !isIncome"
      v-model="fundingAccountId"
      name="quick-add-funding"
      :legend="t('quickAdd.funding')"
      :options="tiles(fundingAccounts)"
    />
    <template v-else-if="isPoolTransfer">
      <AccountTiles
        v-model="poolAccountId"
        name="quick-add-pool"
        :legend="t('quickAdd.poolAccount')"
        :options="tiles(poolAccounts)"
      />
      <AccountTiles
        v-model="recipientAccountId"
        name="quick-add-recipient"
        :legend="t('quickAdd.recipientAccount')"
        :options="tiles(recipientAccounts)"
      />
    </template>

    <p v-if="needsAccount" class="hint">{{ t('history.archivedHint') }}</p>
    <IouEffect v-if="effectLabel" data-testid="quick-add-effect">{{ effectLabel }}</IouEffect>
  </div>
</template>

<style scoped>
.movement {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.segmented,
.field-row {
  display: flex;
  gap: 8px;
}

.segmented {
  align-self: center;
  width: 200px;
  gap: 0;
  padding: 3px;
  border-radius: 12px;
  background: #e9ebef;
}

button,
input,
select {
  font: inherit;
}

button {
  border: 1px solid var(--line);
  border-radius: 13px;
  background: var(--card);
  color: var(--text);
  cursor: pointer;
}

.segmented.kind {
  width: 240px;
}

.segmented button {
  flex: 1;
  border: 0;
  border-radius: 9px;
  background: transparent;
  padding: 7px 0;
  color: #4b5563;
  font-size: 13px;
  font-weight: 600;
}

.segmented button.selected {
  background: var(--card);
  color: var(--text);
  box-shadow: var(--shadow);
}

.amount-field {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 2px;
  color: var(--muted);
  font-size: 13px;
}

.amount-field__value {
  display: flex;
  max-width: 100%;
  align-items: baseline;
  gap: 6px;
  color: var(--text);
  font-size: 44px;
  font-weight: 700;
  letter-spacing: -0.03em;
}

.amount-field input {
  min-width: 0;
  max-width: 100%;
  border: 0;
  border-radius: 8px;
  background: transparent;
  padding: 0;
  color: inherit;
  font-size: inherit;
  font-weight: inherit;
}

.field {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  color: var(--muted);
  font-size: 12.5px;
  font-weight: 600;
}

.field input,
.field select {
  width: 100%;
  min-height: 46px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--card);
  padding: 10px 12px;
  color: var(--text);
  font-size: 15px;
}

fieldset.presets {
  margin: 0;
  padding: 0;
  border: 0;
}

.presets legend {
  margin-bottom: 6px;
  padding: 0;
  color: var(--muted);
  font-size: 12.5px;
  font-weight: 600;
}

.preset-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

.preset-grid button {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
  padding: 10px 11px;
  text-align: left;
  font-size: 13px;
}

.preset-grid button.selected {
  border-color: var(--brand);
  background: var(--brand-soft);
  box-shadow: inset 0 0 0 1px var(--brand);
}

.preset-grid small {
  color: var(--muted);
  font-size: 11.5px;
}

.note {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.hint {
  margin: 0;
  border-radius: 12px;
  background: var(--warn-soft);
  padding: 10px 12px;
  color: #8a4207;
  font-size: 14px;
}
</style>
