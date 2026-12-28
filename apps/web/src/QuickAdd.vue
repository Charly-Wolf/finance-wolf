<script setup lang="ts">
import type { Currency } from '@finance-wolf/shared'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { fetchAccounts, postTransaction, type Account } from './api'
import { todayInBuenosAires } from './obligations'
import {
  buildQuickAddPreset,
  parseAmountMinor,
  type QuickAddPreset,
  type QuickAddPresetInput,
} from './quick-add'

const { t } = useI18n()
const currencies: Currency[] = ['ARS', 'USD', 'EUR']
const presets: QuickAddPreset[] = ['mine', 'hers', 'shared', 'pool-to-me', 'pool-to-her']

const accounts = ref<Account[]>([])
const currency = ref<Currency>('ARS')
const preset = ref<QuickAddPreset>('shared')
const amount = ref('')
const description = ref('')
const date = ref(todayInBuenosAires())
const fundingAccountId = ref('')
const categoryAccountId = ref('')
const poolAccountId = ref('')
const recipientAccountId = ref('')
const loadingAccounts = ref(true)
const submitting = ref(false)
const loadFailed = ref(false)
const formError = ref(false)
const saved = ref(false)
let retryRequest: { key: string; id: string } | undefined

const isPoolTransfer = computed(
  () => preset.value === 'pool-to-me' || preset.value === 'pool-to-her',
)
const eligibleAccounts = computed(() =>
  accounts.value.filter((account) => !account.archived && account.currency === currency.value),
)
const categoryAccounts = computed(() =>
  eligibleAccounts.value.filter((account) => account.kind === 'expense'),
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
}

watch([currency, preset], selectDefaults)

onMounted(async () => {
  try {
    accounts.value = await fetchAccounts()
    selectDefaults()
  } catch {
    loadFailed.value = true
  } finally {
    loadingAccounts.value = false
  }
})

function accountLabel(account: Account): string {
  if (account.code.startsWith('C:Galicia:')) return t('quickAdd.accounts.galicia')
  if (account.code.startsWith('C:MercadoPago:')) return t('quickAdd.accounts.mercadoPago')
  if (account.code.startsWith('P:BancoNacion:')) return t('quickAdd.accounts.shared')
  if (account.code.startsWith('D:')) return t('quickAdd.accounts.daniela')
  if (account.code.startsWith('C:BancoNacion:')) return t('quickAdd.accounts.bancoNacion')
  return account.code
}

function effectMessage(): string {
  const key = `quickAdd.effects.${preset.value}`
  return t(key)
}

async function submit() {
  saved.value = false
  formError.value = false

  const amountMinor = parseAmountMinor(amount.value)
  const common = {
    id: '',
    date: date.value,
    description: description.value.trim(),
    amountMinor,
    currency: currency.value,
  }
  let input: QuickAddPresetInput

  if (amountMinor === undefined || !common.date || !common.description) {
    formError.value = true
    return
  }

  if (isPoolTransfer.value) {
    if (!poolAccountId.value || !recipientAccountId.value) {
      formError.value = true
      return
    }
    input = {
      ...common,
      amountMinor,
      preset: preset.value as 'pool-to-me' | 'pool-to-her',
      poolAccountId: poolAccountId.value,
      recipientAccountId: recipientAccountId.value,
    }
  } else {
    if (!fundingAccountId.value || !categoryAccountId.value) {
      formError.value = true
      return
    }
    input = {
      ...common,
      amountMinor,
      preset: preset.value as 'mine' | 'hers' | 'shared',
      fundingAccountId: fundingAccountId.value,
      categoryAccountId: categoryAccountId.value,
    }
  }

  submitting.value = true
  try {
    const key = JSON.stringify(input)
    if (retryRequest?.key !== key) retryRequest = { key, id: crypto.randomUUID() }
    await postTransaction(buildQuickAddPreset({ ...input, id: retryRequest.id }))
    saved.value = true
    amount.value = ''
    description.value = ''
    retryRequest = undefined
  } catch {
    formError.value = true
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <section class="quick-add" :aria-busy="loadingAccounts">
    <header class="quick-add__header">
      <h2>{{ t('quickAdd.heading') }}</h2>
    </header>

    <form class="quick-add__form" @submit.prevent="submit">
      <div class="segmented" role="group" aria-label="currency">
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
          <span>{{ currency === 'USD' ? 'US$' : currency === 'EUR' ? '€' : '$' }}</span>
          <input
            v-model="amount"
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
        <label v-if="!isPoolTransfer" class="field">
          <span>{{ t('quickAdd.category') }}</span>
          <select v-model="categoryAccountId" data-testid="quick-add-category" required>
            <option value="" disabled>{{ t('quickAdd.select') }}</option>
            <option v-for="account in categoryAccounts" :key="account.id" :value="account.id">
              {{ accountLabel(account) }}
            </option>
          </select>
        </label>
      </div>

      <fieldset>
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

      <fieldset v-if="!isPoolTransfer">
        <legend>{{ t('quickAdd.funding') }}</legend>
        <div class="chips">
          <button
            v-for="account in fundingAccounts"
            :key="account.id"
            type="button"
            :class="{ selected: fundingAccountId === account.id }"
            :aria-pressed="fundingAccountId === account.id"
            @click="fundingAccountId = account.id"
          >
            {{ accountLabel(account) }}
          </button>
        </div>
      </fieldset>

      <div v-else class="field-row">
        <label class="field">
          <span>{{ t('quickAdd.poolAccount') }}</span>
          <select v-model="poolAccountId" required>
            <option value="" disabled>{{ t('quickAdd.select') }}</option>
            <option v-for="account in poolAccounts" :key="account.id" :value="account.id">
              {{ accountLabel(account) }}
            </option>
          </select>
        </label>
        <label class="field">
          <span>{{ t('quickAdd.recipientAccount') }}</span>
          <select v-model="recipientAccountId" required>
            <option value="" disabled>{{ t('quickAdd.select') }}</option>
            <option v-for="account in recipientAccounts" :key="account.id" :value="account.id">
              {{ accountLabel(account) }}
            </option>
          </select>
        </label>
      </div>

      <p class="effect">{{ effectMessage() }}</p>
      <p v-if="loadFailed" class="message error">{{ t('quickAdd.loadError') }}</p>
      <p v-if="formError" class="message error">{{ t('quickAdd.saveError') }}</p>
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
  color: #14171c;
}

.quick-add__header {
  text-align: center;
}

h2 {
  margin: 0 0 16px;
  font-size: 1.25rem;
}

.quick-add__form {
  display: flex;
  flex-direction: column;
  gap: 16px;
}

.segmented,
.chips,
.field-row,
.preset-grid {
  display: flex;
  gap: 8px;
}

.segmented {
  align-self: center;
  width: 220px;
  padding: 4px;
  border-radius: 12px;
  background: #e9ebef;
}

.segmented button {
  flex: 1;
}

button,
input,
select {
  font: inherit;
}

button {
  border: 1px solid #e2e5e9;
  border-radius: 12px;
  background: #fff;
  color: #596273;
  cursor: pointer;
}

button.selected {
  border-color: #0d7a69;
  background: #e3f3ef;
  color: #0b5d50;
  box-shadow: inset 0 0 0 1px #0d7a69;
}

button:disabled {
  cursor: wait;
  opacity: 0.7;
}

.segmented button {
  padding: 7px;
  border: 0;
}

.segmented button.selected {
  background: #fff;
  color: #14171c;
  box-shadow: 0 1px 4px rgb(16 24 40 / 10%);
}

.amount-field {
  display: flex;
  flex-direction: column;
  align-items: center;
  gap: 5px;
  color: var(--muted);
  font-size: 0.8rem;
}

.amount-field__value {
  display: flex;
  align-items: baseline;
  gap: 5px;
  color: #14171c;
  font-size: 1.8rem;
  font-weight: 700;
}

.amount-field input {
  width: 250px;
  border: 0;
  background: transparent;
  color: inherit;
  font-size: 2.5rem;
  font-weight: 700;
  text-align: left;
}

.field {
  display: flex;
  flex: 1;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  color: var(--muted);
  font-size: 0.8rem;
  font-weight: 600;
}

.field input,
.field select {
  width: 100%;
  min-height: 46px;
  border: 1px solid #e2e5e9;
  border-radius: 12px;
  background: #fff;
  padding: 10px 12px;
  color: #14171c;
}

fieldset {
  margin: 0;
  padding: 0;
  border: 0;
}

legend {
  margin-bottom: 7px;
  color: var(--muted);
  font-size: 0.8rem;
  font-weight: 600;
}

.preset-grid {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
}

.preset-grid button {
  display: flex;
  flex-direction: column;
  gap: 2px;
  padding: 10px;
  text-align: left;
}

.preset-grid small {
  color: var(--muted);
}

.chips {
  flex-wrap: wrap;
}

.chips button {
  padding: 8px 12px;
}

.effect {
  margin: 0;
  border: 1px dashed #cfd5dc;
  border-radius: 14px;
  background: #f7f8fa;
  padding: 12px;
  color: #4b5563;
  font-size: 0.9rem;
}

.message {
  margin: 0;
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

.submit {
  width: 100%;
  border-color: #0d7a69;
  background: #0d7a69;
  padding: 13px;
  color: #fff;
  font-weight: 700;
}

@media (max-width: 480px) {
  .field-row {
    flex-direction: column;
  }

  .preset-grid {
    grid-template-columns: repeat(2, 1fr);
  }
}
</style>
