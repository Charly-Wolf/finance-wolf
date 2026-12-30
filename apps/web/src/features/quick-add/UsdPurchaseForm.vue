<script setup lang="ts">
import { useToday } from '../../composables/useToday'
import {
  deriveFxRate,
  splitPoolAmount,
  type IouDeltas,
  type LiveOpening,
} from '@finance-wolf/shared'
import { computed, nextTick, ref, watch } from 'vue'
import { useI18n } from 'vue-i18n'
import { focusFirstInvalid } from '../../lib/focusFirstInvalid'
import BeforeOpeningQuestion from '../../components/BeforeOpeningQuestion.vue'
import IouEffect from '../../components/IouEffect.vue'
import AmountInput from '../../components/AmountInput.vue'
import FieldError from '../../components/FieldError.vue'
import { useBeforeOpening } from '../../composables/useBeforeOpening'
import { useViewer } from '../../composables/useViewer'
import type { Account } from '../../lib/api'
import { debtPhrase } from '../../lib/debtWording'
import { presetIouDelta } from '../../lib/iouEffect'
import { formatMoney, formatRate, parseAmountMinor } from '../../lib/money'
import { buildUsdPurchase, type UsdOwner, type UsdPurchaseValues } from '../../lib/quickAdd'

const props = defineProps<{
  accounts: Account[]
  opening?: LiveOpening | null
  debt?: IouDeltas | undefined
  /** The parent shows the debt line, from `effect`. */
  effectOutside?: boolean
}>()
const emit = defineEmits<{ dirty: [value: boolean] }>()
const { t } = useI18n()
const { me } = useViewer()
const owners = computed<UsdOwner[]>(() => [
  'half',
  ...(me.value === 'C' ? (['carlos', 'daniela'] as const) : (['daniela', 'carlos'] as const)),
])

/** Each one's dollars once they are typed; the proportion until then. */
function ownerDetail(option: UsdOwner): string {
  const usdMinor = option === 'half' ? parseAmountMinor(usd.value) : undefined
  if (usdMinor === undefined) return t(`quickAdd.usd.ownerDetails.${option}`)
  const { carlosMinor, sisterMinor } = splitPoolAmount(usdMinor)
  const amount = formatMoney(carlosMinor, 'USD')
  if (carlosMinor === sisterMinor) return t('quickAdd.usd.eachGets', { amount })
  return t('quickAdd.usd.bothGet', { amount, other: formatMoney(sisterMinor, 'USD') })
}

function ownerLabel(option: UsdOwner): string {
  // "Míos" is written under `carlos`.
  if (me.value === 'D' && option === 'daniela') return t('quickAdd.usd.owners.carlos')
  if (me.value === 'D' && option === 'carlos') return t('quickAdd.usd.owners.otherCarlos')
  return t(`quickAdd.usd.owners.${option}`)
}
const usdCodes = {
  carlos: 'C:BancoNacion:USD:Carlos',
  daniela: 'D:BancoNacion:USD:Daniela',
}

const ars = ref('')
const usd = ref('')
const { today, refreshToday } = useToday()
const date = ref(today.value)
/** Undefined until the description is touched: from then on it is never replaced. */
const typed = ref<string>()
const description = computed({
  get: () => typed.value ?? suggestedDescription(date.value),
  set: (value) => (typed.value = value),
})

function suggestedDescription(day: string): string {
  if (!day) return ''
  const date = day.split('-').reverse().join('-')
  return t('quickAdd.usd.suggestedDescription', { date })
}
const owner = ref<UsdOwner>('half')
const before = useBeforeOpening(
  () => date.value,
  () => props.opening,
)
const { answer, openingDate } = before
const unanswered = computed(() => !before.mark.value)

function accountId(code: string) {
  return props.accounts.find((account) => account.code === code && !account.archived)?.id
}

/** The accounts of the purchase, or undefined while one of them is not there. */
const chosen = computed(() => {
  const poolArsAccountId = accountId('P:BancoNacion:ARS')
  const carlosUsdAccountId = accountId(usdCodes.carlos)
  const danielaUsdAccountId = accountId(usdCodes.daniela)
  const fxArsAccountId = accountId('FX:ARS')
  const fxUsdAccountId = accountId('FX:USD')
  // Only whoever gets dollars needs an account.
  if (owner.value !== 'daniela' && !carlosUsdAccountId) return undefined
  if (owner.value !== 'carlos' && !danielaUsdAccountId) return undefined
  if (!poolArsAccountId || !fxArsAccountId || !fxUsdAccountId) return undefined
  return {
    poolArsAccountId,
    carlosUsdAccountId: carlosUsdAccountId ?? '',
    danielaUsdAccountId: danielaUsdAccountId ?? '',
    fxArsAccountId,
    fxUsdAccountId,
  }
})
const blocked = computed(() => !chosen.value)

const amounts = computed(() => {
  const arsMinor = parseAmountMinor(ars.value)
  const usdMinor = parseAmountMinor(usd.value)
  if (arsMinor === undefined || usdMinor === undefined) return undefined
  const fxRate = deriveFxRate(arsMinor, usdMinor)
  return fxRate === undefined ? undefined : { arsMinor, usdMinor, fxRate }
})

const purchase = computed(() => {
  if (!amounts.value || !chosen.value) return undefined
  return { owner: owner.value, ...amounts.value, ...chosen.value }
})

/** Who gets how many dollars: the odd centavo is Carlos's. */
function halfLabel(usdMinor: number): string {
  const { carlosMinor, sisterMinor } = splitPoolAmount(usdMinor)
  const amount = formatMoney(carlosMinor, 'USD')
  if (carlosMinor === sisterMinor) return t('quickAdd.usd.halfEach', { amount })
  return t('quickAdd.usd.halfUneven', { amount, other: formatMoney(sisterMinor, 'USD') })
}

const effectLabel = computed(() => {
  if (!purchase.value) return undefined
  // The ID and the description do not change the debt.
  const request = buildUsdPurchase({ ...purchase.value, id: '', date: date.value, description: '' })
  const delta = presetIouDelta(request, props.accounts)
  if (delta === undefined) return undefined
  if (purchase.value.owner === 'half') return halfLabel(purchase.value.usdMinor)
  if (delta === 0) return t('quickAdd.effect.none')
  const before = props.debt?.ARS
  return before === undefined ? undefined : debtPhrase(t, me.value, before, delta, 'ARS')?.text
})

const effect = computed(() => {
  if (answer.value === 'included' && openingDate.value) return t('beforeOpening.noEffect')
  return unanswered.value ? undefined : effectLabel.value
})

/** Saving was tried: from then on each missing field says so, until it is corrected. */
const checked = ref(false)
const root = ref<HTMLElement | null>(null)
type Field = 'usd' | 'ars' | 'description' | 'date' | 'before'

function missing(): Partial<Record<Field, string>> {
  const found: Partial<Record<Field, string>> = {}
  const need = (field: Field, ok: unknown, message: string = field) => {
    if (!ok) found[field] = t(`quickAdd.missing.${message}`)
  }
  need('usd', parseAmountMinor(usd.value) !== undefined)
  need('ars', parseAmountMinor(ars.value) !== undefined)
  need('description', description.value.trim())
  need('date', date.value)
  // Its message is written by the question itself.
  need('before', before.mark.value)
  if (date.value > today.value) need('date', false, 'future')
  return found
}
const errors = computed(() => (checked.value ? missing() : {}))

function showErrors(): boolean {
  checked.value = true
  // Once the messages are on screen.
  void nextTick(() => focusFirstInvalid(root.value))
  return Object.keys(missing()).length > 0
}

function invalid(field: Field) {
  if (!errors.value[field]) return {}
  const described = { 'data-invalid': true, 'aria-describedby': `purchase-${field}-error` }
  return { ...described, 'aria-invalid': true }
}

/** The values as typed, or undefined while something is missing or invalid. */
function read(): UsdPurchaseValues | undefined {
  const text = description.value.trim()
  const mark = before.mark.value
  if (!purchase.value || !mark || Object.keys(missing()).length) return undefined
  return { date: date.value, description: text, ...mark, ...purchase.value }
}

watch(
  () => !!(ars.value || usd.value || typed.value?.trim()),
  (dirty) => emit('dirty', dirty),
)

defineExpose({ read, blocked, unanswered, askAgain: before.reset, effect, showErrors })
</script>

<template>
  <div ref="root" class="purchase">
    <div class="field">
      <label>
        <span>{{ t('quickAdd.usd.usd') }}</span>
        <AmountInput
          v-model="usd"
          data-testid="usd-usd"
          placeholder="0,00"
          required
          v-bind="invalid('usd')"
        />
      </label>
      <FieldError id="purchase-usd-error" :message="errors.usd" />
    </div>
    <div class="field">
      <label>
        <span>{{ t('quickAdd.usd.ars') }}</span>
        <AmountInput
          v-model="ars"
          data-testid="usd-ars"
          placeholder="0,00"
          required
          v-bind="invalid('ars')"
        />
      </label>
      <FieldError id="purchase-ars-error" :message="errors.ars" />
    </div>
    <p v-if="amounts" class="note" data-testid="usd-rate" aria-live="polite">
      {{ t('quickAdd.usd.rate', { rate: formatRate(amounts.fxRate) }) }}
    </p>

    <div class="field">
      <label>
        <span>{{ t('quickAdd.description') }}</span>
        <input
          v-model="description"
          data-testid="usd-description"
          autocomplete="off"
          required
          v-bind="invalid('description')"
        />
      </label>
      <FieldError id="purchase-description-error" :message="errors.description" />
    </div>
    <div class="field">
      <label>
        <span>{{ t('quickAdd.date') }}</span>
        <input
          v-model="date"
          data-testid="usd-date"
          type="date"
          :max="today"
          required
          v-bind="invalid('date')"
          @focus="refreshToday"
        />
      </label>
      <FieldError id="purchase-date-error" :message="errors.date" />
    </div>

    <BeforeOpeningQuestion
      v-if="openingDate"
      v-model="answer"
      :opening-date="openingDate"
      :date="date"
      :missing="!!errors.before"
    />

    <fieldset>
      <legend>{{ t('quickAdd.usd.forWhom') }}</legend>
      <div class="owners">
        <button
          v-for="option in owners"
          :key="option"
          type="button"
          :data-testid="`usd-owner-${option}`"
          :class="{ selected: owner === option }"
          :aria-pressed="owner === option"
          @click="owner = option"
        >
          <strong>{{ ownerLabel(option) }}</strong>
          <small>{{ ownerDetail(option) }}</small>
        </button>
      </div>
    </fieldset>

    <p class="note">{{ t('quickAdd.usd.hint') }}</p>
    <p v-if="blocked && accounts.length" class="missing">{{ t('quickAdd.usd.missingAccount') }}</p>
    <IouEffect v-if="effect && !effectOutside" icon="scale" data-testid="usd-effect">
      {{ effect }}
    </IouEffect>
  </div>
</template>

<style scoped>
.purchase {
  display: flex;
  flex-direction: column;
  gap: 14px;
}

.field label {
  display: flex;
  flex-direction: column;
  gap: 6px;
}

.field {
  display: flex;
  flex-direction: column;
  gap: 6px;
  min-width: 0;
  color: var(--muted);
  font-size: 12.5px;
  font-weight: 600;
}

.field input {
  width: 100%;
  min-height: 46px;
  border: 1px solid var(--line);
  border-radius: 12px;
  background: var(--card);
  padding: 10px 12px;
  color: var(--text);
  font: inherit;
  font-size: 15px;
}

fieldset {
  min-width: 0;
  margin: 0;
  border: 0;
  padding: 0;
}

legend {
  margin-bottom: 6px;
  padding: 0;
  color: var(--muted);
  font-size: 12.5px;
  font-weight: 600;
}

.owners {
  display: grid;
  grid-template-columns: repeat(3, 1fr);
  gap: 8px;
}

button {
  display: flex;
  min-width: 0;
  flex-direction: column;
  gap: 2px;
  border: 1px solid var(--line);
  border-radius: 13px;
  background: var(--card);
  padding: 10px 11px;
  color: var(--text);
  font: inherit;
  font-size: 13px;
  text-align: left;
  overflow-wrap: anywhere;
  cursor: pointer;
}

button.selected {
  border-color: var(--brand);
  background: var(--brand-soft);
  box-shadow: inset 0 0 0 1px var(--brand);
}

small {
  color: var(--muted);
  font-size: 11.5px;
}

.note {
  margin: 0;
  color: var(--muted);
  font-size: 13px;
}

.missing {
  margin: 0;
  border-radius: 12px;
  background: var(--warn-soft);
  padding: 10px 12px;
  color: #8a4207;
  font-size: 14px;
}
</style>
