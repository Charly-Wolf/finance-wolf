<script setup lang="ts">
import { accountBrand, commonFirst } from '../../lib/accounts'
import { useToday } from '../../composables/useToday'
import {
  isCommonForeignAccount,
  suggestRotationSplit,
  type ObligationListItem,
  type PayObligationRequest,
} from '@finance-wolf/shared'
import { computed, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import AccountTiles from '../../components/AccountTiles.vue'
import AppIcon from '../../components/AppIcon.vue'
import BottomSheet from '../../components/BottomSheet.vue'
import IouEffect from '../../components/IouEffect.vue'
import TurnSelect from '../../components/TurnSelect.vue'
import { useViewer } from '../../composables/useViewer'
import type { Account } from '../../lib/api'
import { monthLabel } from '../../lib/dates'
import { paymentIouDelta } from '../../lib/iouEffect'
import { formatMoney, minorToAmountInput } from '../../lib/money'
import { obligationIcon } from '../../lib/obligationIcon'
import type { TurnChoice } from '../../lib/turn'
import { accountLabel, dueLabel } from './labels'
import AmountInput from '../../components/AmountInput.vue'
import {
  allocationToRequest,
  parseShareMinor,
  paymentTotalMinor,
  validatePaymentAmounts,
} from './obligations'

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
const { me } = useViewer()
const fundingAccounts = computed(() =>
  commonFirst(
    props.accounts.filter(
      (account) =>
        !account.archived &&
        account.kind === 'asset' &&
        account.currency === props.item.currency &&
        !isCommonForeignAccount(account),
    ),
  ),
)

const shares = props.item.suggestedAllocation
const principal = ref(
  props.item.expectedMinor === null ? '' : minorToAmountInput(props.item.expectedMinor),
)
const interest = ref('')
const extra = ref('')
const { today, refreshToday } = useToday()
const paymentDate = ref(today.value)
const fundingAccountId = ref(
  fundingAccounts.value.find((account) => account.owner === 'P')?.id ??
    fundingAccounts.value.find((account) => account.owner === me.value)?.id ??
    fundingAccounts.value[0]?.id ??
    '',
)
const carlosShare = ref(shares ? minorToAmountInput(shares.C) : '')
const danielaShare = ref(shares ? minorToAmountInput(shares.D) : '')
const invalid = ref(false)

const funding = computed(() =>
  fundingAccounts.value.find((account) => account.id === fundingAccountId.value),
)

// Only a rotation bill depends on who pays; the others keep what the API suggests.
const isRotation = props.item.allocationRule === 'rotation'
const turn = ref<TurnChoice>(props.item.responsible)
let sharesEdited = false

function suggestShares() {
  const payer = funding.value?.owner
  if (!isRotation || sharesEdited || !payer) return
  const total = paymentTotalMinor(principal.value, interest.value, extra.value)
  const split =
    total === undefined
      ? undefined
      : suggestRotationSplit(
          total,
          payer,
          turn.value === 'C' || turn.value === 'D' ? turn.value : null,
        )
  carlosShare.value = split ? minorToAmountInput(split.C) : ''
  danielaShare.value = split ? minorToAmountInput(split.D) : ''
}

watch([principal, interest, extra, funding], suggestShares, { immediate: true })
// A new turn asks for a new suggestion, even over edited shares.
watch(turn, () => {
  sharesEdited = false
  suggestShares()
})

/** Said when someone pays a bill on the other one's turn. */
const turnNotice = computed(() => {
  const payer = funding.value?.owner
  if (!isRotation || (payer !== 'C' && payer !== 'D')) return undefined
  if ((turn.value !== 'C' && turn.value !== 'D') || turn.value === payer) return undefined
  return t('turn.paidBy', { turn: t(`turn.${turn.value}`), payer: t(`turn.${payer}`) })
})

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
    label: accountLabel(t, account.code, me.value),
    ...accountBrand(account.code),
    detail: account.owner ? t(`obligations.accountOwners.${account.owner}`) : undefined,
  })),
)
const effectLabel = computed(() => {
  const account = funding.value
  if (!account?.owner || !paymentFields.value) return undefined
  const delta = paymentIouDelta({ ...account, owner: account.owner }, paymentFields.value)
  if (delta === undefined) return undefined
  if (delta === 0) return t('obligations.effect.none')
  return t(`obligations.effect.${delta > 0 ? 'danielaOwes' : 'carlosOwes'}`, {
    amount: formatMoney(Math.abs(delta), account.currency),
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
      <AmountInput v-model="principal" class="amount" data-testid="pay-principal" required />
    </label>
    <div class="field-row">
      <label class="field">
        <span>{{ t('obligations.interest') }}</span>
        <AmountInput v-model="interest" data-testid="pay-interest" />
      </label>
      <label class="field">
        <span>{{ t('obligations.extra') }}</span>
        <AmountInput v-model="extra" />
      </label>
    </div>
    <label class="field">
      <span>{{ t('obligations.paymentDate') }}</span>
      <input
        v-model="paymentDate"
        data-testid="pay-date"
        type="date"
        :max="today"
        required
        @focus="refreshToday"
      />
    </label>
    <TurnSelect v-if="isRotation" v-model="turn" testid="pay-turn" />
    <AccountTiles
      v-model="fundingAccountId"
      name="funding"
      :legend="t('obligations.funding')"
      :options="fundingOptions"
    />
    <p v-if="isRotation" class="hint">{{ t('obligations.suggested') }}</p>
    <div class="field-row">
      <label class="field">
        <span>{{ t('obligations.carlosShare') }}</span>
        <AmountInput v-model="carlosShare" data-testid="pay-share-c" @input="sharesEdited = true" />
      </label>
      <label class="field">
        <span>{{ t('obligations.danielaShare') }}</span>
        <AmountInput
          v-model="danielaShare"
          data-testid="pay-share-d"
          @input="sharesEdited = true"
        />
      </label>
    </div>
    <p class="hint">{{ t('obligations.sharesHint') }}</p>
    <IouEffect v-if="effectLabel" data-testid="pay-effect">
      <span>{{ turnNotice ? `${turnNotice} ${effectLabel}` : effectLabel }}</span>
    </IouEffect>
    <p v-if="invalid || failed" class="message error" role="alert">
      {{ t(!invalid && beforeCutoff ? 'errors.beforeCutoff' : 'obligations.saveError') }}
    </p>
    <button class="submit" data-testid="pay-submit" :disabled="submitting">
      {{ submitting ? t('obligations.saving') : t('obligations.confirmPayment') }}
    </button>
  </BottomSheet>
</template>

<style scoped src="./obligations.css"></style>
<style scoped src="../../components/categoryTones.css"></style>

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
  font-size: var(--font-xl);
}

header p,
.hint {
  color: var(--muted);
  font-size: var(--font-m);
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
  font-size: var(--font-m);
  font-weight: 600;
}

.field input {
  width: 100%;
  min-height: 44px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  background: var(--card);
  padding: 9px 13px;
  color: var(--text);
  font-size: var(--font-l);
}

.field input.amount {
  font-size: var(--font-title);
  font-weight: 700;
}

.submit {
  border-color: var(--brand);
  border-radius: var(--radius-panel);
  background: var(--brand);
  padding: 14px;
  color: var(--on-fill);
  font-size: var(--font-l);
  font-weight: 700;
}
</style>
