<script setup lang="ts">
import type { BalancesResponse, Currency } from '@finance-wolf/shared'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { todayInBuenosAires } from '../../lib/dates'
import { minorToAmountInput, parseAmountMinor } from '../../lib/money'
import { settlementDirection, type SettlementInput } from './balances'
import { accountLabel } from './labels'

// Mounted once per opening, so every field starts fresh from the balance.
const props = defineProps<{
  currency: Currency
  iouMinor: number
  accounts: BalancesResponse['accounts']
  submitting: boolean
  failed: boolean
}>()
const emit = defineEmits<{
  close: []
  submit: [input: Omit<SettlementInput, 'id' | 'description'>]
}>()
const { t } = useI18n()

const carlosAccounts = computed(() => props.accounts.filter((account) => account.owner === 'C'))
const danielaAccounts = computed(() => props.accounts.filter((account) => account.owner === 'D'))

const settlementDate = ref(todayInBuenosAires())
const settlementAmount = ref(minorToAmountInput(Math.abs(props.iouMinor)))
const carlosAccountId = ref(carlosAccounts.value[0]?.id ?? '')
const danielaAccountId = ref(danielaAccounts.value[0]?.id ?? '')
const invalid = ref(false)

function submit() {
  const amountMinor = parseAmountMinor(settlementAmount.value)
  invalid.value =
    !amountMinor ||
    !settlementDate.value ||
    !carlosAccountId.value ||
    !danielaAccountId.value ||
    amountMinor > Math.abs(props.iouMinor)
  if (invalid.value || !amountMinor) return

  emit('submit', {
    amountMinor,
    currency: props.currency,
    date: settlementDate.value,
    carlosAccountId: carlosAccountId.value,
    danielaAccountId: danielaAccountId.value,
    iouMinor: props.iouMinor,
  })
}
</script>

<template>
  <form class="settlement" @submit.prevent="submit">
    <div class="settlement__heading">
      <h3>{{ t('balances.settlementHeading') }}</h3>
      <button type="button" class="close" @click="emit('close')">×</button>
    </div>
    <p>
      {{
        t(
          settlementDirection(iouMinor) === 'd-to-c'
            ? 'balances.danielaPaysCarlos'
            : 'balances.carlosPaysDaniela',
        )
      }}
    </p>
    <label>
      <span>{{ t('balances.amount') }}</span>
      <input v-model="settlementAmount" inputmode="decimal" required />
    </label>
    <label>
      <span>{{ t('balances.date') }}</span>
      <input v-model="settlementDate" data-testid="settlement-date" type="date" required />
    </label>
    <label>
      <span>{{ t('balances.carlosAccount') }}</span>
      <select v-model="carlosAccountId" required>
        <option value="" disabled>{{ t('balances.select') }}</option>
        <option v-for="account in carlosAccounts" :key="account.id" :value="account.id">
          {{ accountLabel(t, account.code) }}
        </option>
      </select>
    </label>
    <label>
      <span>{{ t('balances.danielaAccount') }}</span>
      <select v-model="danielaAccountId" required>
        <option value="" disabled>{{ t('balances.select') }}</option>
        <option v-for="account in danielaAccounts" :key="account.id" :value="account.id">
          {{ accountLabel(t, account.code) }}
        </option>
      </select>
    </label>
    <p v-if="invalid || failed" class="banner error">{{ t('balances.saveError') }}</p>
    <button class="primary submit" data-testid="settlement-submit" :disabled="submitting">
      {{ submitting ? t('balances.saving') : t('balances.save') }}
    </button>
  </form>
</template>

<style scoped src="./balances.css"></style>

<style scoped>
.settlement {
  border: 1px solid #e2e5e9;
  border-radius: 18px;
  background: #fff;
  box-shadow: 0 1px 6px rgb(16 24 40 / 5%);
  display: flex;
  flex-direction: column;
  gap: 12px;
  margin-top: 16px;
  padding: 18px;
}

.settlement__heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
}

.settlement__heading h3 {
  margin-bottom: 0;
}

.close {
  border: 0;
  background: transparent;
  font-size: 1.4rem;
}

.settlement p {
  margin-bottom: 0;
  color: var(--muted);
}

.settlement label {
  display: flex;
  flex-direction: column;
  gap: 5px;
  color: var(--muted);
  font-size: 0.8rem;
  font-weight: 600;
}

.settlement input,
.settlement select {
  min-height: 44px;
  border: 1px solid #e2e5e9;
  border-radius: 12px;
  background: #fff;
  padding: 9px 11px;
  color: #14171c;
  font: inherit;
}

.submit {
  padding: 12px;
  font-weight: 700;
}
</style>
