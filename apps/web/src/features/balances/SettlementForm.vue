<script setup lang="ts">
import { useToday } from '../../composables/useToday'
import {
  PERSON_NAMES,
  type BalancesResponse,
  type Currency,
  type LiveOpening,
  type Person,
} from '@finance-wolf/shared'
import { computed, nextTick, reactive, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { focusFirstInvalid } from '../../lib/focusFirstInvalid'
import AccountTiles from '../../components/AccountTiles.vue'
import AppIcon from '../../components/AppIcon.vue'
import BeforeOpeningQuestion from '../../components/BeforeOpeningQuestion.vue'
import BottomSheet from '../../components/BottomSheet.vue'
import IouEffect from '../../components/IouEffect.vue'
import FieldError from '../../components/FieldError.vue'
import { useBeforeOpening } from '../../composables/useBeforeOpening'
import { useViewer } from '../../composables/useViewer'
import { accountBrand, accountKey } from '../../lib/accounts'
import { presetIouDelta } from '../../lib/iouEffect'
import { formatMoney, minorToAmountInput, parseAmountMinor } from '../../lib/money'
import type { SettlementInput } from './balances'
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

const { today, refreshToday } = useToday()
const settlementDate = ref(today.value)
// Positive debt means Daniela owes Carlos, so Carlos is the one paid.
const creditor = computed<Person>(() => (props.iouMinor > 0 ? 'C' : 'D'))
const debtor = computed<Person>(() => (creditor.value === 'C' ? 'D' : 'C'))
const debt = computed(() => Math.abs(props.iouMinor))
// The common account only holds pesos.
const poolAccount = computed(() =>
  props.accounts.find((account) => account.owner === 'P' && account.currency === 'ARS'),
)
const source = ref<'person' | 'pool'>('person')
const fromPool = computed(() => source.value === 'pool')
/** From the pool only half pays the debt, so twice as much can leave it (D28). */
const limit = computed(() => (fromPool.value ? debt.value * 2 : debt.value))

const settlementAmount = ref(minorToAmountInput(debt.value))
watch(source, () => (settlementAmount.value = minorToAmountInput(limit.value)))
const amountMinor = computed(() => parseAmountMinor(settlementAmount.value))
const over = computed(() => (amountMinor.value ?? 0) > limit.value)

// Carlos's placeholder is offered only where Carlos has nothing else, as with euros.
function ownedBy(owner: Person) {
  const all = props.accounts.filter((account) => account.owner === owner)
  const named = all.filter((account) => accountKey(account.code) !== 'carlosUnreconciled')
  return named.length ? named : all
}
// Only the viewer's own account is chosen beforehand.
const firstOwn = (owner: Person) => (owner === me.value ? (ownedBy(owner)[0]?.id ?? '') : '')
const chosen = reactive<Record<Person, string>>({ C: firstOwn('C'), D: firstOwn('D') })
/** The one paid first, then the one who pays; the common account needs no choice. */
const sides = computed(() => (fromPool.value ? [creditor.value] : [creditor.value, debtor.value]))
const missing = (owner: Person) => tried.value && !chosen[owner]

function legend(owner: Person): string {
  const side = owner === creditor.value ? 'to' : 'from'
  return owner === me.value
    ? t(`balances.${side}Mine`)
    : t(`balances.${side}Theirs`, { name: PERSON_NAMES[owner] })
}

const sources = computed(() => {
  const paysMe = debtor.value !== me.value
  return [
    {
      id: 'person',
      label: paysMe ? t('balances.theyPay', { name: otherName.value }) : t('balances.iPay'),
      detail: t(paysMe ? 'balances.theyPayHow' : 'balances.iPayHow'),
    },
    {
      id: 'pool',
      label: t('balances.fromPool'),
      detail:
        creditor.value === me.value
          ? t('balances.forMe')
          : t('balances.forThem', { name: otherName.value }),
    },
  ]
})

const debtSentence = computed(() =>
  t(fromMe(props.iouMinor) > 0 ? 'balances.owesMeAmount' : 'balances.iOweAmount', {
    name: otherName.value,
    amount: formatMoney(debt.value, props.currency),
  }),
)

const limitText = computed(() => {
  const amount = formatMoney(limit.value, props.currency)
  if (over.value) return t(fromPool.value ? 'balances.overPool' : 'balances.overDebt', { amount })
  if (!fromPool.value) return undefined
  return creditor.value === me.value
    ? t('balances.poolHintMine', { amount })
    : t('balances.poolHintTheirs', { amount, name: PERSON_NAMES[creditor.value] })
})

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
    ...accountBrand(account.code),
  }))
}

function request() {
  return {
    amountMinor: amountMinor.value ?? 0,
    currency: props.currency,
    iouMinor: props.iouMinor,
    carlosAccountId: chosen.C,
    danielaAccountId: chosen.D,
    ...(fromPool.value ? { poolAccountId: poolAccount.value?.id } : {}),
  }
}

const effectLabel = computed(() => {
  if (!amountMinor.value || over.value) return undefined
  // The accounts may still be unchosen: who holds each one is enough to know the effect.
  const pays = fromPool.value ? poolAccount.value : ownedBy(debtor.value)[0]
  const paid = ownedBy(creditor.value)[0]
  if (!pays || !paid) return undefined
  const delta = presetIouDelta(
    {
      preset: 'settlement',
      amountMinor: amountMinor.value,
      currency: props.currency,
      fromAccountId: pays.id,
      toAccountId: paid.id,
    },
    props.accounts.map((account) => ({ ...account, kind: 'asset' as const })),
  )
  if (delta === undefined) return undefined
  const left = props.iouMinor + delta
  if (left === 0) return t('balances.after.settled')
  const down = t('balances.after.down', {
    amount: formatMoney(Math.abs(delta), props.currency),
  })
  const rest = t(`balances.after.${fromMe(left) > 0 ? 'owesMe' : 'iOwe'}`, {
    name: otherName.value,
    amount: formatMoney(Math.abs(left), props.currency),
  })
  return `${down} ${rest}`
})

function submit() {
  tried.value = true
  const mark = before.mark.value
  invalid.value = !amountMinor.value || !settlementDate.value
  if (!mark || invalid.value || over.value || sides.value.some((owner) => !chosen[owner])) {
    void nextTick(() => focusFirstInvalid(root.value))
    return
  }

  emit('submit', { ...mark, ...request(), date: settlementDate.value })
}
</script>

<template>
  <BottomSheet labelledby="settle-title" :busy="submitting" @close="emit('close')" @submit="submit">
    <div class="heading">
      <h3 id="settle-title">{{ t(`balances.settlementHeadings.${currency}`) }}</h3>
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
    <div ref="root" class="fields">
      <p class="hint">{{ debtSentence }}</p>
      <AccountTiles
        v-if="poolAccount"
        v-model="source"
        name="settlement-source"
        :legend="t('balances.source')"
        :options="sources"
      />
      <label class="field">
        <span>{{
          fromPool ? t(`balances.poolAmount.${currency}`) : t(`balances.amountIn.${currency}`)
        }}</span>
        <AmountInput
          v-model="settlementAmount"
          class="amount"
          required
          :aria-invalid="over"
          :data-invalid="over ? '' : undefined"
          aria-describedby="settlement-limit"
        />
      </label>
      <p v-if="limitText" id="settlement-limit" :class="over ? 'field-error' : 'hint'">
        {{ limitText }}
      </p>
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
      <BeforeOpeningQuestion
        v-if="openingDate"
        v-model="answer"
        :opening-date="openingDate"
        :date="settlementDate"
        :missing="tried"
      />
      <div
        v-for="owner in sides"
        :key="owner"
        tabindex="-1"
        :data-invalid="missing(owner) ? '' : undefined"
        :aria-describedby="missing(owner) ? `settlement-${owner}-error` : undefined"
      >
        <AccountTiles
          v-model="chosen[owner]"
          :name="`settlement-${owner}`"
          :legend="legend(owner)"
          :options="tiles(ownedBy(owner))"
        />
        <FieldError
          :id="`settlement-${owner}-error`"
          :message="missing(owner) ? t('balances.chooseAccount') : undefined"
        />
      </div>
    </div>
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
    <button class="primary submit" data-testid="settlement-submit" :disabled="submitting || over">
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
  font-size: var(--font-xl);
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

/* The sheet spaces its own children; these sit one level down. */
.fields {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.hint {
  color: var(--muted);
  font-size: var(--font-m);
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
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
  border-radius: var(--radius-panel);
  padding: 14px;
  font-size: var(--font-l);
  font-weight: 700;
}
</style>
