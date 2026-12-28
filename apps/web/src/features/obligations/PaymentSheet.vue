<script setup lang="ts">
import type { ObligationListItem, PayObligationRequest } from '@finance-wolf/shared'
import { computed, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AccountTiles from '../../components/AccountTiles.vue'
import AppIcon from '../../components/AppIcon.vue'
import BottomSheet from '../../components/BottomSheet.vue'
import IouEffect from '../../components/IouEffect.vue'
import type { Account } from '../../lib/api'
import { monthLabel, todayInBuenosAires } from '../../lib/dates'
import { paymentIouDelta } from '../../lib/iouEffect'
import { formatMoney, minorToAmountInput } from '../../lib/money'
import { obligationIcon } from '../../lib/obligationIcon'
import { accountLabel, dueLabel } from './labels'
import { allocationToRequest, parseShareMinor, validatePaymentAmounts } from './obligations'

// Mounted once per opening, so every field starts fresh from the obligation.
const props = defineProps<{
  item: ObligationListItem
  accounts: Account[]
  submitting: boolean
  failed: boolean
  beforeCutoff?: boolean
}>()
const emit = defineEmits<{ close: []; submit: [request: Omit<PayObligationRequest, 'id'>] }>()
const { t } = useI18n()
const fundingAccounts = computed(() =>
  props.accounts.filter(
    (account) =>
      !account.archived && account.kind === 'asset' && account.currency === props.item.currency,
  ),
)

const shares = props.item.suggestedAllocation
const principal = ref(
  props.item.expectedMinor === null ? '' : minorToAmountInput(props.item.expectedMinor),
)
const interest = ref('')
const extra = ref('')
const paymentDate = ref(todayInBuenosAires())
const fundingAccountId = ref(
  fundingAccounts.value.find((account) => account.owner === 'P')?.id ??
    fundingAccounts.value[0]?.id ??
    '',
)
const carlosShare = ref(shares ? minorToAmountInput(shares.C) : '')
const danielaShare = ref(shares ? minorToAmountInput(shares.D) : '')
const invalid = ref(false)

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
const fundingOptions = computed(() =>
  fundingAccounts.value.map((account) => ({
    id: account.id,
    label: accountLabel(t, account.code),
    detail: account.owner ? t(`obligations.accountOwners.${account.owner}`) : undefined,
  })),
)
const effectLabel = computed(() => {
  const funding = fundingAccounts.value.find((account) => account.id === fundingAccountId.value)
  if (!funding?.owner || !paymentFields.value) return undefined
  const delta = paymentIouDelta({ ...funding, owner: funding.owner }, paymentFields.value)
  if (delta === undefined) return undefined
  if (delta === 0) return t('obligations.effect.none')
  return t(`obligations.effect.${delta > 0 ? 'danielaOwes' : 'carlosOwes'}`, {
    amount: formatMoney(Math.abs(delta), funding.currency),
  })
})

async function copyReference(reference: string) {
  await navigator.clipboard.writeText(reference)
}

function submit() {
  const requestFields = paymentFields.value
  invalid.value = !paymentDate.value || !fundingAccountId.value || !requestFields
  if (invalid.value || !requestFields) return
  emit('submit', {
    date: paymentDate.value,
    fundingAccountId: fundingAccountId.value,
    ...requestFields,
  })
}
</script>

<template>
  <BottomSheet labelledby="pay-title" @close="emit('close')" @submit="submit">
    <header>
      <span :class="['icon-tile', obligationIcon(item.label)]">
        <AppIcon :name="obligationIcon(item.label)" />
      </span>
      <div>
        <h3 id="pay-title">{{ item.label }}</h3>
        <p>
          {{ item.property.name }} · {{ monthLabel(item.period) }} ·
          {{ dueLabel(t, item) }}
        </p>
      </div>
      <button
        type="button"
        class="close"
        :aria-label="t('obligations.close')"
        @click="emit('close')"
      >
        <AppIcon name="close" />
      </button>
    </header>

    <div class="actions">
      <a
        v-if="item.biller.portalUrl"
        :href="item.biller.portalUrl"
        target="_blank"
        rel="noreferrer"
      >
        <AppIcon name="external" />{{ t('obligations.portal') }} {{ item.biller.name }}
      </a>
      <button
        v-if="item.reference"
        type="button"
        data-testid="copy-reference"
        :aria-label="t('obligations.copyReferenceValue', { reference: item.reference })"
        @click="copyReference(item.reference)"
      >
        <AppIcon name="copy" />{{ item.reference }}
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
    <AccountTiles
      v-model="fundingAccountId"
      name="funding"
      :legend="t('obligations.funding')"
      :options="fundingOptions"
    />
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
    <IouEffect v-if="effectLabel" data-testid="pay-effect">{{ effectLabel }}</IouEffect>
    <p v-if="invalid || failed" class="message error" role="alert">
      {{ t(!invalid && beforeCutoff ? 'errors.beforeCutoff' : 'obligations.saveError') }}
    </p>
    <button class="submit" data-testid="pay-submit" :disabled="submitting">
      {{ submitting ? t('obligations.saving') : t('obligations.confirmPayment') }}
    </button>
  </BottomSheet>
</template>

<style scoped src="./obligations.css"></style>

<style scoped>
.actions :deep(.icon) {
  width: 15px;
  height: 15px;
}

header {
  display: flex;
  align-items: center;
  gap: 12px;
}

header div {
  flex: 1;
  min-width: 0;
}

h3 {
  font-size: 17px;
}

header p,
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

.field span {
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
  border-color: var(--brand);
  border-radius: 14px;
  background: var(--brand);
  padding: 14px;
  color: #fff;
  font-size: 15px;
  font-weight: 700;
}
</style>
