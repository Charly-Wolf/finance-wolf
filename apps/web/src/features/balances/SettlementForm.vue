<script setup lang="ts">
import { useToday } from '../../composables/useToday'
import type { BalancesResponse, Currency, LiveOpening } from '@finance-wolf/shared'
import { computed, nextTick, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { focusFirstInvalid } from '../../lib/focusFirstInvalid'
import AccountTiles from '../../components/AccountTiles.vue'
import AppIcon from '../../components/AppIcon.vue'
import BeforeOpeningQuestion from '../../components/BeforeOpeningQuestion.vue'
import BottomSheet from '../../components/BottomSheet.vue'
import IouEffect from '../../components/IouEffect.vue'
import { useBeforeOpening } from '../../composables/useBeforeOpening'
import { useViewer } from '../../composables/useViewer'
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
  /** The save ended without a clear answer. */
  unclear?: boolean
  /** An earlier date asks whether the opening had the payment. */
  opening?: LiveOpening | null
  /** Why the opening refused the payment. */
  refusal?:
    | 'errors.beforeCutoff'
    | 'beforeOpening.answer'
    | 'beforeOpening.changed'
    | 'beforeOpening.removed'
    | undefined
}>()
const emit = defineEmits<{
  close: []
  submit: [input: Omit<SettlementInput, 'id' | 'description'>]
}>()
const { t } = useI18n()
const { me, otherName, fromMe } = useViewer()

const carlosAccounts = computed(() => props.accounts.filter((account) => account.owner === 'C'))
const danielaAccounts = computed(() => props.accounts.filter((account) => account.owner === 'D'))

const { today, refreshToday } = useToday()
const settlementDate = ref(today.value)
const settlementAmount = ref(minorToAmountInput(Math.abs(props.iouMinor)))
const carlosAccountId = ref(carlosAccounts.value[0]?.id ?? '')
const danielaAccountId = ref(danielaAccounts.value[0]?.id ?? '')
const invalid = ref(false)
/** Saving was tried: the opening question says if it has no answer. */
const tried = ref(false)
const root = ref<HTMLElement | null>(null)

const before = useBeforeOpening(
  () => settlementDate.value,
  () => props.opening,
)
const { answer, openingDate } = before
const unanswered = computed(() => !before.mark.value)

// A request to answer is over once there is an answer.
const shownRefusal = computed(() => {
  const asks = props.refusal === 'beforeOpening.answer' || props.refusal === 'beforeOpening.changed'
  return asks && openingDate.value && answer.value ? undefined : props.refusal
})

const errorKey = computed(() => {
  if (invalid.value) return 'balances.saveError'
  return shownRefusal.value ?? (props.unclear ? 'errors.saveUnknown' : 'balances.saveError')
})

defineExpose({ unanswered, askAgain: before.reset })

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
  const mark = before.mark.value
  if (!mark) {
    tried.value = true
    void nextTick(() => focusFirstInvalid(root.value))
    return
  }
  const amountMinor = parseAmountMinor(settlementAmount.value)
  invalid.value =
    !amountMinor ||
    !settlementDate.value ||
    !carlosAccountId.value ||
    !danielaAccountId.value ||
    amountMinor > Math.abs(props.iouMinor)
  if (invalid.value || !amountMinor) return

  emit('submit', {
    ...mark,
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
  <BottomSheet labelledby="settle-title" :busy="submitting" @close="emit('close')" @submit="submit">
    <div class="heading">
      <h3 id="settle-title">{{ t('balances.settlementHeading') }}</h3>
      <button
        type="button"
        class="close"
        :aria-label="t('balances.close')"
        :disabled="submitting"
        @click="emit('close')"
      >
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
      <input
        v-model="settlementDate"
        data-testid="settlement-date"
        type="date"
        :max="today"
        required
        @focus="refreshToday"
      />
    </label>
    <div v-if="openingDate" ref="root">
      <BeforeOpeningQuestion
        v-model="answer"
        :opening-date="openingDate"
        :date="settlementDate"
        :missing="tried"
      />
    </div>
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
    <IouEffect
      v-if="answer === 'included' && openingDate"
      icon="scale"
      data-testid="settlement-effect"
    >
      {{ t('beforeOpening.noEffect') }}
    </IouEffect>
    <IouEffect v-else-if="effectLabel && !unanswered" icon="scale" data-testid="settlement-effect">
      {{ effectLabel }}
    </IouEffect>
    <p v-if="invalid || failed || unclear || shownRefusal" class="banner error" role="alert">
      {{ t(errorKey) }}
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
