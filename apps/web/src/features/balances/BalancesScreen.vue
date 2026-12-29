<script setup lang="ts">
import {
  isOwnCommonAccount,
  type BalancesResponse,
  type Currency,
  type LiveOpening,
} from '@finance-wolf/shared'
import { computed, nextTick, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useViewer } from '../../composables/useViewer'
import { useLoad } from '../../composables/useLoad'
import {
  fetchBalances,
  fetchOpening,
  isBeforeCutoff,
  isOpeningRefusal,
  postTransaction,
} from '../../lib/api'
import { formatMoney as money } from '../../lib/money'
import { personAmounts } from '../../lib/personAmounts'
import { createRetryId } from '../../lib/retryId'
import { buildSettlementRequest, type SettlementInput } from './balances'
import { accountLabel } from './labels'
import SettlementForm from './SettlementForm.vue'
import WhyBalance from './WhyBalance.vue'

const emit = defineEmits<{ open: [screen: 'history'] }>()
const { t } = useI18n()
const { me, other, otherName, fromMe } = useViewer()
const summary = ref<BalancesResponse | null>(null)
const selectedCurrency = ref<Currency | null>(null)
const submitting = ref(false)
const saveError = ref(false)
const refusal = ref<InstanceType<typeof SettlementForm>['$props']['refusal']>()
const opening = ref<LiveOpening | null>(null)
const settlementForm = ref<InstanceType<typeof SettlementForm>>()
const saved = ref(false)
// Remounts the form on each opening, so every field starts fresh.
const openings = ref(0)
const retry = createRetryId()

const selectedIou = computed(
  () =>
    summary.value?.iou.find((balance) => balance.currency === selectedCurrency.value)?.minor ?? 0,
)
const mainBalance = computed(() => summary.value?.iou.find((b) => b.currency === 'ARS'))
// Euros show only when there are any.
const otherBalances = computed(
  () =>
    summary.value?.iou.filter(
      (b) => b.currency === 'USD' || (b.currency === 'EUR' && b.minor !== 0),
    ) ?? [],
)
const mine = computed(() => personAmounts(summary.value?.people ?? [], me.value))
const hers = computed(() => personAmounts(summary.value?.people ?? [], other.value))
const pool = computed(
  () => summary.value?.pool.filter((b) => b.currency === 'ARS' || b.minor !== 0) ?? [],
)
const ownInCommon = computed(
  () =>
    summary.value?.accounts.flatMap((account) =>
      account.minor !== null && isOwnCommonAccount(account)
        ? [{ ...account, minor: account.minor }]
        : [],
    ) ?? [],
)
// Carlos's everyday accounts always show to him; any other one only while it holds money.
// A withheld balance is never listed.
const outsideAll = computed(
  () =>
    summary.value?.accounts.flatMap((account) => {
      const { minor } = account
      const listed =
        minor !== null &&
        account.owner !== 'P' &&
        !isOwnCommonAccount(account) &&
        (minor !== 0 || /^C:(Galicia|MercadoPago):ARS$/.test(account.code))
      return listed ? [{ ...account, minor }] : []
    }) ?? [],
)
const outside = computed(() => outsideAll.value.filter((account) => account.owner === me.value))
const outsideHers = computed(() =>
  outsideAll.value.filter((account) => account.owner === other.value),
)
const selectedAccounts = computed(
  () =>
    summary.value?.accounts.filter((account) => account.currency === selectedCurrency.value) ?? [],
)
function iouText(minor: number): string {
  const name = otherName.value
  if (fromMe(minor) > 0) return t('balances.owesMe', { name })
  if (fromMe(minor) < 0) return t('balances.iOwe', { name })
  return t('balances.settled')
}

const { loading, loadFailed, load } = useLoad(async () => {
  summary.value = await fetchBalances()
})

/** False when it cannot be read: the API still refuses an unanswered earlier date. */
async function loadOpening(): Promise<boolean> {
  try {
    opening.value = await fetchOpening()
    return true
  } catch {
    return false
  }
}

function openSettlement(currency: Currency) {
  if (!summary.value) return
  const iou = summary.value.iou.find((balance) => balance.currency === currency)
  if (!iou || iou.minor === 0) return

  selectedCurrency.value = currency
  openings.value += 1
  saveError.value = false
  refusal.value = undefined
  saved.value = false
  void loadOpening()
}

function closeSettlement() {
  selectedCurrency.value = null
  retry.reset()
}

/** The opening refused the payment: read what changed, the debt included, and ask again. */
async function askAboutOpening(error: unknown, answered: boolean) {
  await load()
  // Nothing is left to pay.
  if (!selectedIou.value) return closeSettlement()
  if (!(await loadOpening())) {
    if (isBeforeCutoff(error)) refusal.value = 'errors.beforeCutoff'
    else saveError.value = true
  } else if (answered) {
    settlementForm.value?.askAgain()
    refusal.value = opening.value ? 'beforeOpening.changed' : 'beforeOpening.removed'
  } else {
    // Wait for the question to appear with the opening just read.
    await nextTick()
    refusal.value = settlementForm.value?.unanswered
      ? 'beforeOpening.answer'
      : 'errors.beforeCutoff'
  }
}

async function submitSettlement(input: Omit<SettlementInput, 'id' | 'description'>) {
  saveError.value = false
  refusal.value = undefined
  submitting.value = true
  try {
    await postTransaction(
      buildSettlementRequest({
        ...input,
        id: retry.idFor(JSON.stringify(input)),
        description: t('balances.settlementDescription'),
      }),
    )
    saved.value = true
    await load()
    closeSettlement()
  } catch (error) {
    if (isOpeningRefusal(error)) await askAboutOpening(error, 'beforeOpening' in input)
    else saveError.value = true
  } finally {
    submitting.value = false
  }
}

onMounted(load)
</script>

<template>
  <section class="balances" :aria-busy="loading">
    <p v-if="loadFailed" class="banner error">{{ t('balances.loadError') }}</p>
    <template v-else-if="summary">
      <p v-if="summary.provisional" class="banner warning">{{ t('balances.provisional') }}</p>

      <article
        :class="['card person mine', `person-${me.toLowerCase()}`]"
        data-testid="balance-mine"
      >
        <h2>{{ t('balances.mine') }}</h2>
        <strong class="big">{{ money(mine.ars, 'ARS') }}</strong>
        <strong class="mid">{{ money(mine.usd, 'USD') }}</strong>
        <strong v-if="mine.eur !== 0" class="mid">{{ money(mine.eur, 'EUR') }}</strong>
        <small>{{ t('balances.mineHint') }}</small>
        <small v-if="me === 'D'">{{ t('balances.mineMissing') }}</small>
      </article>

      <article
        :class="['card person hers', `person-${other.toLowerCase()}`]"
        data-testid="balance-hers"
      >
        <h2>{{ t('balances.hers', { name: otherName }) }}</h2>
        <strong class="mid">{{ money(hers.ars, 'ARS') }}</strong>
        <strong>{{ money(hers.usd, 'USD') }}</strong>
        <strong v-if="hers.eur !== 0">{{ money(hers.eur, 'EUR') }}</strong>
        <small v-if="other === 'D'">{{ t('balances.hersHint') }}</small>
      </article>

      <article v-if="mainBalance" class="card main-balance" data-testid="balance-main">
        <h2>{{ t('balances.debtHeading') }}</h2>
        <div class="debt">
          <span
            :class="{ up: fromMe(mainBalance.minor) > 0, down: fromMe(mainBalance.minor) < 0 }"
            data-testid="balance-main-sentence"
            >{{ iouText(mainBalance.minor) }}</span
          >
          <strong :class="{ negative: fromMe(mainBalance.minor) < 0 }">
            {{ money(Math.abs(mainBalance.minor), mainBalance.currency) }}
          </strong>
        </div>
        <small>
          <template v-for="balance in otherBalances" :key="balance.currency">
            <template v-if="balance.minor === 0">
              {{ balance.currency }} · {{ t('balances.upToDate') }}.
            </template>
          </template>
          {{ t('balances.debtIncluded') }}
        </small>
        <template v-for="balance in otherBalances" :key="balance.currency">
          <div v-if="balance.minor !== 0" class="other">
            <span :class="fromMe(balance.minor) > 0 ? 'up' : 'down'">
              {{ iouText(balance.minor) }}
              <b>{{ money(Math.abs(balance.minor), balance.currency) }}</b>
            </span>
            <button
              type="button"
              :aria-label="`${t('balances.recordPayment')} (${balance.currency})`"
              :data-testid="`balance-settle-${balance.currency}`"
              @click="openSettlement(balance.currency)"
            >
              {{ t('balances.settle') }}
            </button>
          </div>
        </template>
        <button
          v-if="mainBalance.minor !== 0"
          type="button"
          class="primary"
          :data-testid="`balance-settle-${mainBalance.currency}`"
          @click="openSettlement(mainBalance.currency)"
        >
          {{ t('balances.recordPayment') }}
        </button>
      </article>

      <WhyBalance :iou="summary.iou" @history="emit('open', 'history')" />

      <article class="card" data-testid="balance-common">
        <h2>
          {{ t('balances.poolHeading') }} <small>{{ t('balances.poolHolder') }}</small>
        </h2>
        <div v-for="balance in pool" :key="balance.currency" class="balance-row">
          <span>{{ t(`balances.poolCurrencies.${balance.currency}`) }}</span>
          <strong>{{ money(balance.minor, balance.currency) }}</strong>
        </div>
        <div v-for="account in ownInCommon" :key="account.id" class="balance-row">
          <span>{{ t(`balances.ownDollars.${account.owner}`) }}</span>
          <strong>{{ money(account.minor, account.currency) }}</strong>
        </div>
      </article>

      <article v-if="me === 'C' || outside.length" class="card" data-testid="balance-outside">
        <h2>
          {{ t('balances.accountsHeading') }} <small>{{ t('balances.outside') }}</small>
        </h2>
        <div v-for="account in outside" :key="account.id" class="balance-row">
          <span>{{ accountLabel(t, account.code, me) }}</span>
          <strong>{{ money(account.minor, account.currency) }}</strong>
        </div>
      </article>

      <article v-if="outsideHers.length" class="card" data-testid="balance-outside-hers">
        <h2>
          {{ t('balances.hersAccounts', { name: otherName }) }}
          <small>{{ t('balances.outsideHers') }}</small>
        </h2>
        <div v-for="account in outsideHers" :key="account.id" class="balance-row">
          <span>{{ accountLabel(t, account.code, me) }}</span>
          <strong>{{ money(account.minor, account.currency) }}</strong>
        </div>
      </article>
    </template>

    <p v-if="saved" class="banner success">{{ t('balances.saved') }}</p>

    <SettlementForm
      v-if="selectedCurrency"
      ref="settlementForm"
      :key="openings"
      :currency="selectedCurrency"
      :iou-minor="selectedIou"
      :accounts="selectedAccounts"
      :submitting="submitting"
      :failed="saveError"
      :opening="opening"
      :refusal="refusal"
      @close="closeSettlement"
      @submit="submitSettlement"
    />
  </section>
</template>

<style scoped src="./balances.css"></style>

<style scoped>
.balances {
  width: min(100%, 560px);
  margin: 0 auto;
  color: var(--text);
}

.warning {
  background: var(--warn-soft);
  color: #8a4207;
}

.success {
  background: var(--ok-soft);
  color: var(--ok);
}

.card {
  margin-bottom: 12px;
  border: 1px solid var(--line);
  border-radius: var(--radius);
  background: var(--card);
  padding: 16px;
  box-shadow: var(--shadow);
}

.person {
  display: flex;
  flex-direction: column;
  gap: 2px;
  font-variant-numeric: tabular-nums;
  overflow-wrap: anywhere;
}

.person small {
  margin-top: 4px;
  color: var(--muted);
  font-size: 11.5px;
}

.person-c strong {
  color: var(--carlos);
}

.person-d strong {
  color: var(--dani);
}

.person .big {
  font-size: 30px;
  letter-spacing: -0.03em;
}

.person .mid {
  font-size: 20px;
  letter-spacing: -0.02em;
}

.main-balance {
  color: var(--muted);
  font-size: 13px;
}

.debt {
  display: flex;
  flex-wrap: wrap;
  align-items: baseline;
  justify-content: space-between;
  gap: 8px;
  color: var(--text);
}

.debt strong {
  color: var(--ok);
  font-size: 20px;
  overflow-wrap: anywhere;
}

.debt strong.negative {
  color: var(--bad);
}

.main-balance small {
  display: block;
  margin-top: 4px;
  color: var(--muted);
  font-size: 11.5px;
}

.main-balance > button {
  width: 100%;
  margin-top: 12px;
  border-radius: 14px;
  padding: 14px;
  font-size: 15px;
  font-weight: 700;
}

.other {
  display: flex;
  align-items: center;
  justify-content: space-between;
  gap: 10px;
  border-top: 1px solid var(--line);
  margin-top: 10px;
  padding-top: 10px;
  text-align: left;
}

.other b {
  display: block;
  color: var(--text);
  font-size: 15px;
}

.other button {
  min-height: 40px;
}

.card h2 {
  display: flex;
  flex-wrap: wrap;
  justify-content: space-between;
  gap: 6px;
  margin: 0 0 6px;
  color: var(--muted);
  font-size: 12px;
  letter-spacing: 0.06em;
  text-transform: uppercase;
}

.card h2 small {
  font-size: 11.5px;
  font-weight: 500;
  letter-spacing: 0;
  text-transform: none;
}

.balance-row {
  display: flex;
  justify-content: space-between;
  gap: 12px;
  padding: 10px 0;
  border-bottom: 1px solid var(--line);
  font-size: 13px;
}

.balance-row:last-child {
  border-bottom: 0;
}

.up {
  color: var(--ok);
}

.down {
  color: var(--bad);
}
</style>
