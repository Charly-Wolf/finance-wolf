<script setup lang="ts">
import type { Currency } from '@finance-wolf/shared'
import { computed, onMounted, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AccountTiles from '../../components/AccountTiles.vue'
import IouEffect from '../../components/IouEffect.vue'
import { accountKey } from '../../lib/accounts'
import { fetchAccounts, postTransaction, type Account } from '../../lib/api'
import { todayInBuenosAires } from '../../lib/dates'
import { presetIouDelta } from '../../lib/iouEffect'
import { formatMoney, parseAmountMinor } from '../../lib/money'
import { createRetryId } from '../../lib/retryId'
import { buildQuickAddPreset, type QuickAddPreset, type QuickAddPresetInput } from './quickAdd'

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
const retry = createRetryId()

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
  if (account.code.startsWith('D:')) return t('quickAdd.accounts.daniela')
  const key = accountKey(account.code)
  // Quick add has no name for Carlos's unreconciled account.
  return key && key !== 'carlosUnreconciled' ? t(`quickAdd.accounts.${key}`) : account.code
}

function tiles(list: Account[]) {
  return list.map((account) => ({ id: account.id, label: accountLabel(account) }))
}

const effectLabel = computed(() => {
  const amountMinor = parseAmountMinor(amount.value)
  if (amountMinor === undefined) return undefined
  const common = { amountMinor, currency: currency.value }
  const delta = presetIouDelta(
    preset.value === 'pool-to-me' || preset.value === 'pool-to-her'
      ? {
          ...common,
          preset: preset.value,
          poolAccountId: poolAccountId.value,
          recipientAccountId: recipientAccountId.value,
        }
      : {
          ...common,
          preset: preset.value,
          fundingAccountId: fundingAccountId.value,
          categoryAccountId: categoryAccountId.value,
        },
    accounts.value,
  )
  if (delta === undefined) return undefined
  if (delta === 0) return t('quickAdd.effect.none')
  return t(`quickAdd.effect.${delta > 0 ? 'danielaOwes' : 'carlosOwes'}`, {
    amount: formatMoney(Math.abs(delta), currency.value),
  })
})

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
    const id = retry.idFor(JSON.stringify(input))
    await postTransaction(buildQuickAddPreset({ ...input, id }))
    saved.value = true
    amount.value = ''
    description.value = ''
    retry.reset()
  } catch {
    formError.value = true
  } finally {
    submitting.value = false
  }
}
</script>

<template>
  <section class="quick-add" :aria-busy="loadingAccounts">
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

      <fieldset class="presets">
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
        v-if="!isPoolTransfer"
        v-model="fundingAccountId"
        name="quick-add-funding"
        :legend="t('quickAdd.funding')"
        :options="tiles(fundingAccounts)"
      />
      <template v-else>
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

      <IouEffect v-if="effectLabel" data-testid="quick-add-effect">{{ effectLabel }}</IouEffect>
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
  color: var(--text);
}

.quick-add__form {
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

button:disabled {
  cursor: wait;
  opacity: 0.7;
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
