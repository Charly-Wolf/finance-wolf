<script setup lang="ts">
import type { ObligationListItem, PayObligationRequest } from '@finance-wolf/shared'
import { computed, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import type { Account } from '../../lib/api'
import { monthLabel, todayInBuenosAires } from '../../lib/dates'
import { formatMoney, minorToAmountInput } from '../../lib/money'
import { obligationIcon } from '../../lib/obligationIcon'
import { accountLabel, dueLabel } from './labels'
import {
  allocationToRequest,
  parseShareMinor,
  paymentIouDelta,
  validatePaymentAmounts,
} from './obligations'

// Mounted once per opening, so every field starts fresh from the obligation.
const props = defineProps<{
  item: ObligationListItem
  accounts: Account[]
  submitting: boolean
  failed: boolean
}>()
const emit = defineEmits<{ close: []; submit: [request: Omit<PayObligationRequest, 'id'>] }>()
const { t } = useI18n()
const dialog = ref<HTMLFormElement | null>(null)
// A drag that starts in a field and ends on the scrim must not close the sheet.
const pressedScrim = ref(false)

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

onMounted(() => dialog.value?.focus())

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
    amount: formatMoney(Math.abs(delta), funding.currency),
  })
})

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
  <div
    class="scrim"
    @pointerdown="pressedScrim = $event.target === $event.currentTarget"
    @click.self="pressedScrim && emit('close')"
  >
    <form
      ref="dialog"
      class="sheet"
      role="dialog"
      aria-modal="true"
      aria-labelledby="pay-title"
      tabindex="-1"
      @submit.prevent="submit"
      @keydown.esc="emit('close')"
      @keydown.tab="trapFocus"
    >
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
      <fieldset>
        <legend>{{ t('obligations.funding') }}</legend>
        <label v-for="account in fundingAccounts" :key="account.id" class="option">
          <input v-model="fundingAccountId" type="radio" name="funding" :value="account.id" />
          <span>{{ accountLabel(t, account.code) }}</span>
          <small v-if="account.owner">{{ t(`obligations.accountOwners.${account.owner}`) }}</small>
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
      <p v-if="invalid || failed" class="message error" role="alert">
        {{ t('obligations.saveError') }}
      </p>
      <button class="submit" data-testid="pay-submit" :disabled="submitting">
        {{ submitting ? t('obligations.saving') : t('obligations.confirmPayment') }}
      </button>
    </form>
  </div>
</template>

<style scoped src="./obligations.css"></style>

<style scoped>
.actions :deep(.icon) {
  width: 15px;
  height: 15px;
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
