<script setup lang="ts">
import type { BalancesResponse, Currency } from '@finance-wolf/shared'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AccountTiles from '../../components/AccountTiles.vue'
import AppIcon from '../../components/AppIcon.vue'
import BottomSheet from '../../components/BottomSheet.vue'
import IouEffect from '../../components/IouEffect.vue'
import { useViewer } from '../../composables/useViewer'
import { todayInBuenosAires } from '../../lib/dates'
import { presetIouDelta } from '../../lib/iouEffect'
import { formatMoney, minorToAmountInput, parseAmountMinor } from '../../lib/money'
import { buildSettlementRequest, settlementDirection, type SettlementInput } from './balances'
import { accountLabel } from './labels'
import AmountInput from '../../components/AmountInput.vue'

// Mounted once per opening, so every field starts fresh from the balance.
const props = defineProps<{
  currency: Currency
  iouMinor: number
  accounts: BalancesResponse['accounts']
  submitting: boolean
  failed: boolean
  beforeCutoff?: boolean
}>()
const emit = defineEmits<{
  close: []
  submit: [input: Omit<SettlementInput, 'id' | 'description'>]
}>()
const { t } = useI18n()
const { me, otherName, fromMe } = useViewer()

const carlosAccounts = computed(() => props.accounts.filter((account) => account.owner === 'C'))
const danielaAccounts = computed(() => props.accounts.filter((account) => account.owner === 'D'))

const settlementDate = ref(todayInBuenosAires())
const settlementAmount = ref(minorToAmountInput(Math.abs(props.iouMinor)))
const carlosAccountId = ref(carlosAccounts.value[0]?.id ?? '')
const danielaAccountId = ref(danielaAccounts.value[0]?.id ?? '')
const invalid = ref(false)

function tiles(accounts: BalancesResponse['accounts']) {
  return accounts.map((account) => ({
    id: account.id,
    label: accountLabel(t, account.code, me.value),
  }))
}

const effectLabel = computed(() => {
  const amountMinor = parseAmountMinor(settlementAmount.value)
  if (!amountMinor || amountMinor > Math.abs(props.iouMinor)) return undefined
  const request = buildSettlementRequest({
    id: '',
    date: '',
    description: '',
    amountMinor,
    currency: props.currency,
    iouMinor: props.iouMinor,
    carlosAccountId: carlosAccountId.value,
    danielaAccountId: danielaAccountId.value,
  })
  if (request.preset !== 'settlement') return undefined
  const delta = presetIouDelta(
    request,
    props.accounts.map((account) => ({ ...account, kind: 'asset' as const })),
  )
  if (delta === undefined) return undefined
  const left = props.iouMinor + delta
  if (left === 0) return t('balances.after.settled')
  return t(`balances.after.${fromMe(left) > 0 ? 'owesMe' : 'iOwe'}`, {
    name: otherName.value,
    amount: formatMoney(Math.abs(left), props.currency),
  })
})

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
  <BottomSheet labelledby="settle-title" @close="emit('close')" @submit="submit">
    <div class="heading">
      <h3 id="settle-title">{{ t('balances.settlementHeading') }}</h3>
      <button type="button" class="close" :aria-label="t('balances.close')" @click="emit('close')">
        <AppIcon name="close" />
      </button>
    </div>
    <p class="hint">
      {{
        t(
          settlementDirection(iouMinor) === 'd-to-c'
            ? 'balances.danielaPaysCarlos'
            : 'balances.carlosPaysDaniela',
        )
      }}
    </p>
    <label class="field">
      <span>{{ t('balances.amount') }}</span>
      <AmountInput v-model="settlementAmount" class="amount" required />
    </label>
    <label class="field">
      <span>{{ t('balances.date') }}</span>
      <input v-model="settlementDate" data-testid="settlement-date" type="date" required />
    </label>
    <AccountTiles
      v-model="carlosAccountId"
      name="settlement-carlos"
      :legend="t('balances.carlosAccount')"
      :options="tiles(carlosAccounts)"
    />
    <AccountTiles
      v-model="danielaAccountId"
      name="settlement-daniela"
      :legend="t('balances.danielaAccount')"
      :options="tiles(danielaAccounts)"
    />
    <IouEffect v-if="effectLabel" data-testid="settlement-effect">{{ effectLabel }}</IouEffect>
    <p v-if="invalid || failed" class="banner error" role="alert">
      {{ t(!invalid && beforeCutoff ? 'errors.beforeCutoff' : 'balances.saveError') }}
    </p>
    <button class="primary submit" data-testid="settlement-submit" :disabled="submitting">
      {{ submitting ? t('balances.saving') : t('balances.save') }}
    </button>
  </BottomSheet>
</template>

<style scoped src="./balances.css"></style>

<style scoped>
.heading {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
}

.heading h3 {
  margin: 0;
  font-size: 17px;
}

.close {
  display: grid;
  min-width: 40px;
  min-height: 40px;
  place-items: center;
  border: 0;
  color: var(--muted);
}

.hint,
.banner {
  margin: 0;
}

.hint {
  color: var(--muted);
  font-size: 13px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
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

.submit {
  border-radius: 14px;
  padding: 14px;
  font-size: 15px;
  font-weight: 700;
}
</style>
