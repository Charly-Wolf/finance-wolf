<script setup lang="ts">
import {
  DEFAULT_SETTINGS,
  isBankCheckAccount,
  isOwnCommonAccount,
  type BalancesResponse,
  type Currency,
  type LastBankCheck,
  type LiveOpening,
} from '@finance-wolf/shared'
import { computed, nextTick, onMounted, ref } from 'vue'
import { useI18n } from 'vue-i18n'
import { useViewer } from '../../composables/useViewer'
import { useLoad } from '../../composables/useLoad'
import { useResume } from '../../composables/useResume'
import {
  fetchBalances,
  fetchBankChecks,
  fetchSettings,
  fetchOpening,
  isBeforeCutoff,
  isOpeningRefusal,
} from '../../lib/api'
import { formatMoney as money } from '../../lib/money'
import { debtHeadingKey } from '../../lib/debtHeading'
import { failedChecks } from '../../lib/failedChecks'
import { commonPesos, debtsOverPart, personParts } from '../../lib/personAmounts'
import { keptEntrySaver } from '../../lib/entrySaver'
import { buildSettlementRequest, type SettlementInput } from './balances'
import { accountLabel, myAccountLabel } from './labels'
import AppIcon from '../../components/AppIcon.vue'
import CommonTotal from '../../components/CommonTotal.vue'
import FoldSection from '../../components/FoldSection.vue'
import OtherPart from '../../components/OtherPart.vue'
import OwnDollars from '../../components/OwnDollars.vue'
import BankCheckSheet from './BankCheckSheet.vue'
import BankRow from './BankRow.vue'
import type { CheckedAccount } from './bankCheck'
import SettlementForm from './SettlementForm.vue'
import WhyBalance from './WhyBalance.vue'

const emit = defineEmits<{ open: [screen: 'history'] }>()
const { t } = useI18n()
const { me, other, otherName, fromMe } = useViewer()
const summary = ref<BalancesResponse | null>(null)
/** Null when the last checks could not be read. */
const checks = ref<LastBankCheck[] | null>(null)
const freshDays = ref(DEFAULT_SETTINGS.bankCheckDays)
const checkingId = ref<string | null>(null)
/** What opened the sheet, to give the focus back. */
let opener: HTMLElement | null = null
const selectedCurrency = ref<Currency | null>(null)
const submitting = ref(false)
const saveError = ref(false)
/** The last save ended without a clear answer. */
const unclear = ref(false)
const refusal = ref<InstanceType<typeof SettlementForm>['$props']['refusal']>()
const opening = ref<LiveOpening | null>(null)
const settlementForm = ref<InstanceType<typeof SettlementForm>>()
const saved = ref<'balances.saved' | 'balances.nothingLeft' | 'errors.savedEarlierVoid' | null>(
  null,
)
// Remounts the form on each opening, so every field starts fresh.
const openings = ref(0)
const status = ref<HTMLElement | null>(null)
// One per currency: paying the other debt is not a change of this payment.
const saverOf = (currency: Currency) => keptEntrySaver(`settlement:${currency}`)

const selectedIou = computed(
  () =>
    summary.value?.iou.find((balance) => balance.currency === selectedCurrency.value)?.minor ?? 0,
)
const mainBalance = computed(() => summary.value?.iou.find((b) => b.currency === 'ARS'))
const otherDebts = computed(
  () => summary.value?.iou.filter((b) => b.currency !== 'ARS' && b.minor !== 0) ?? [],
)
const common = computed(() => commonPesos(summary.value?.people ?? []))
const mine = computed(() => personParts(summary.value?.people ?? [], me.value))
const hers = computed(() => personParts(summary.value?.people ?? [], other.value))
const pool = computed(
  () => summary.value?.pool.filter((b) => b.currency === 'ARS' || b.minor !== 0) ?? [],
)
const checked = computed(() =>
  (summary.value?.accounts ?? []).flatMap((account): CheckedAccount[] =>
    account.minor !== null && isBankCheckAccount(account, me.value)
      ? [{ ...account, minor: account.minor }]
      : [],
  ),
)
// Read from the balances, so the sheet follows them when they are loaded again.
const checking = computed(() => checked.value.find((account) => account.id === checkingId.value))
const pesos = computed(() => checked.value.find((account) => account.owner === 'P'))
const ownInCommon = computed(() => checked.value.filter(isOwnCommonAccount))
// The accounts the viewer can check always show, or an empty one could never be checked; any other one only while it holds money.
// A withheld balance is never listed.
const outsideAll = computed(
  () =>
    summary.value?.accounts.flatMap((account) => {
      const { minor } = account
      const listed =
        minor !== null &&
        account.owner !== 'P' &&
        !isOwnCommonAccount(account) &&
        (minor !== 0 || isBankCheckAccount(account, me.value))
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

// The balances are read from two places: an older answer never replaces a newer one.
let reads = 0
let shown = 0
function show(read: number, balances: BalancesResponse) {
  if (read < shown) return
  shown = read
  summary.value = balances
}

const { loading, loadFailed, load, refresh } = useLoad(async (isCurrent) => {
  const read = ++reads
  // The balances are shown even when the checks cannot be read.
  // Not waited for: it only words the bank rows, and a failed read keeps the last known value.
  void fetchSettings()
    .then((settings) => {
      if (isCurrent()) freshDays.value = settings.bankCheckDays
    })
    .catch(() => {})
  const [balances, last] = await Promise.all([fetchBalances(), fetchBankChecks().catch(() => null)])
  // Recording a difference loads twice in a row: a slow first answer must not win.
  if (!isCurrent()) return
  show(read, balances)
  checks.value = last
})

function lastCheck(account: CheckedAccount): LastBankCheck | null | undefined {
  if (!checks.value) return undefined
  return checks.value.find((check) => check.accountId === account.id) ?? null
}

const failed = computed(() => failedChecks(checks.value))
/** One of the folded accounts did not match, which the fold would hide. */
const bankDiffers = computed(() => Object.keys(failed.value).length > 0)
const overParts = computed(() => debtsOverPart(summary.value?.people ?? []))

function checkTitle(account: CheckedAccount): string {
  return account.owner === 'P' || isOwnCommonAccount(account)
    ? t(`bankCheck.titles.${account.owner}`)
    : t('bankCheck.titles.own', { name: myAccountLabel(t, account, me.value) })
}

/** False when it cannot be read: the API still refuses an unanswered earlier date. */
async function loadOpening(): Promise<boolean> {
  try {
    opening.value = await fetchOpening()
    return true
  } catch {
    return false
  }
}

function openSettlement(currency: Currency, event: Event) {
  if (!summary.value) return
  const iou = summary.value.iou.find((balance) => balance.currency === currency)
  if (!iou || iou.minor === 0) return

  opener = event.currentTarget as HTMLElement
  selectedCurrency.value = currency
  openings.value += 1
  saveError.value = false
  unclear.value = false
  refusal.value = undefined
  saved.value = null
  void loadOpening()
}

function closeSettlement() {
  selectedCurrency.value = null
  opener?.focus()
}

/** Says how a payment ended. The button that had the focus may be gone, so the notice takes it. */
async function announce(outcome: NonNullable<typeof saved.value>) {
  saved.value = outcome
  await nextTick()
  status.value?.focus()
}

/** The user leaves the sheet. A payment without a clear answer is looked for once more. */
async function dismissSettlement() {
  const currency = selectedCurrency.value
  if (submitting.value || !currency) return
  closeSettlement()
  await settleUnclear(currency)
}

/** Finds out how a payment without a clear answer ended. */
async function settleUnclear(currency: Currency) {
  const saver = saverOf(currency)
  if (!saver.pending()) return
  const stored = await saver.settle()
  // The next save looks for it too, so another sheet can be left alone.
  if (selectedCurrency.value || checkingId.value) return
  if (stored) await announce('balances.saved')
  await refreshBalances()
}

/** Reads the balances again and keeps the ones on screen when that fails. */
async function refreshBalances() {
  try {
    const read = ++reads
    show(read, await fetchBalances())
  } catch {
    // They may be old, but the next save still checks what is stored.
  }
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
  if (submitting.value) return
  saveError.value = false
  unclear.value = false
  refusal.value = undefined
  submitting.value = true
  const saver = saverOf(input.currency)
  try {
    const outcome = await saver.save((id) =>
      buildSettlementRequest({
        ...input,
        id,
        description: t('balances.settlementDescription'),
      }),
    )
    if (outcome === 'unknown') {
      unclear.value = true
    } else if (outcome === 'failed') {
      saveError.value = true
      await refreshBalances()
      // Nothing is left to pay.
      if (!selectedIou.value) {
        closeSettlement()
        await announce((await saver.settle()) ? 'balances.saved' : 'balances.nothingLeft')
      }
    } else {
      saver.reset()
      await load()
      closeSettlement()
      await announce(outcome === 'saved' ? 'balances.saved' : 'errors.savedEarlierVoid')
    }
  } catch (error) {
    if (isOpeningRefusal(error)) await askAboutOpening(error, 'beforeOpening' in input)
    else saveError.value = true
  } finally {
    submitting.value = false
  }
}

// Not under an open sheet: what is being typed would change under the hand.
useResume(() => {
  if (!loading.value && !selectedCurrency.value && !checkingId.value) void refresh()
})

onMounted(async () => {
  await load()
  // A payment may have been left without a clear answer by leaving this screen.
  for (const currency of ['ARS', 'USD', 'EUR'] as const) await settleUnclear(currency)
})
</script>

<template>
  <section class="balances" :aria-busy="loading">
    <p
      v-if="saved"
      ref="status"
      :class="['banner', saved === 'balances.saved' ? 'saved' : 'warning']"
      role="status"
      tabindex="-1"
    >
      <AppIcon :name="saved === 'balances.saved' ? 'check' : 'alert'" />
      <span>{{ t(saved) }}</span>
    </p>
    <template v-if="loadFailed">
      <p class="banner error" role="alert">{{ t('balances.loadError') }}</p>
      <button type="button" class="retry" data-testid="balance-retry" @click="load">
        {{ t('balances.retry') }}
      </button>
    </template>
    <p v-else-if="!summary" class="loading" role="status">{{ t('balances.loading') }}</p>
    <template v-else>
      <p v-if="summary.provisional" class="banner warning">{{ t('balances.provisional') }}</p>

      <p
        v-for="over in overParts"
        :key="over.currency"
        class="banner warning over"
        :data-testid="`debt-over-${over.currency}`"
      >
        <AppIcon name="alert" />
        <span>{{
          t(`balances.debtOver.${over.person === me ? 'mine' : 'theirs'}`, {
            debt: t(`balances.debtOver.debt.${over.currency}`),
            name: otherName,
          })
        }}</span>
      </p>

      <CommonTotal :minor="common" :part="mine.ars" :failed-on="failed.P" class="balances-common" />

      <OwnDollars
        :parts="mine.foreign"
        :failed-on="failed[me]"
        detail
        class="balances-dollars"
        data-testid="balance-mine"
      />

      <article class="card" data-testid="balance-hers">
        <OtherPart :parts="hers" :failed="failed" detail />
      </article>

      <article v-if="mainBalance" class="card main-balance" data-testid="balance-main">
        <h2>{{ t(debtHeadingKey(summary.iou)) }}</h2>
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
        <small>{{ t('balances.debtIncluded') }}</small>
        <small>{{ t('balances.debtNote') }}</small>
        <div v-for="balance in otherDebts" :key="balance.currency" class="other">
          <span :class="fromMe(balance.minor) > 0 ? 'up' : 'down'">
            {{ iouText(balance.minor) }}
            <b>{{ money(Math.abs(balance.minor), balance.currency) }}</b>
          </span>
          <button
            type="button"
            :aria-label="`${t('balances.recordPayment')} (${balance.currency})`"
            :data-testid="`balance-settle-${balance.currency}`"
            @click="openSettlement(balance.currency, $event)"
          >
            {{ t('balances.settle') }}
          </button>
        </div>
        <button
          v-if="mainBalance.minor !== 0"
          type="button"
          class="primary"
          :data-testid="`balance-settle-${mainBalance.currency}`"
          @click="openSettlement(mainBalance.currency, $event)"
        >
          <AppIcon name="swap" />
          {{ t('balances.recordPayment') }}
        </button>
      </article>

      <WhyBalance :iou="summary.iou" @history="emit('open', 'history')" />

      <article class="card" data-testid="balance-common">
        <FoldSection
          :title="t('balances.bankHeading')"
          :warning="bankDiffers ? t('balances.bankDiffers') : undefined"
        >
          <template v-for="balance in pool" :key="balance.currency">
            <BankRow
              v-if="balance.currency === 'ARS' && pesos"
              :label="t('balances.poolCurrencies.ARS')"
              :minor="balance.minor"
              currency="ARS"
              :check="lastCheck(pesos)"
              :verify-label="checkTitle(pesos)"
              :fresh-days="freshDays"
              data-testid="bank-row-P"
              @verify="checkingId = pesos.id"
            />
            <div v-else class="balance-row">
              <span>{{ t(`balances.poolCurrencies.${balance.currency}`) }}</span>
              <strong>{{ money(balance.minor, balance.currency) }}</strong>
            </div>
          </template>
          <BankRow
            v-for="account in ownInCommon"
            :key="account.id"
            :label="t(`balances.ownDollars.${account.owner}`)"
            :minor="account.minor"
            :currency="account.currency"
            :person="account.owner === 'D' ? 'D' : 'C'"
            :check="lastCheck(account)"
            :verify-label="checkTitle(account)"
            :fresh-days="freshDays"
            :data-testid="`bank-row-${account.owner}`"
            @verify="checkingId = account.id"
          />
        </FoldSection>
      </article>

      <article v-if="me === 'C' || outside.length" class="card" data-testid="balance-outside">
        <h2>
          {{ t('balances.accountsHeading') }} <small>{{ t('balances.outside') }}</small>
        </h2>
        <template v-for="account in outside" :key="account.id">
          <BankRow
            v-if="isBankCheckAccount(account, me)"
            :label="myAccountLabel(t, account, me)"
            :minor="account.minor"
            :currency="account.currency"
            :check="lastCheck(account)"
            :verify-label="checkTitle(account)"
            :fresh-days="freshDays"
            :data-testid="`bank-row-${account.code}`"
            @verify="checkingId = account.id"
          />
          <div v-else class="balance-row">
            <span>{{ myAccountLabel(t, account, me) }}</span>
            <strong>{{ money(account.minor, account.currency) }}</strong>
          </div>
        </template>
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

    <BankCheckSheet
      v-if="checking"
      :account="checking"
      :title="checkTitle(checking)"
      @close="checkingId = null"
      @changed="load"
    />

    <SettlementForm
      v-if="selectedCurrency"
      ref="settlementForm"
      :key="openings"
      :currency="selectedCurrency"
      :iou-minor="selectedIou"
      :accounts="selectedAccounts"
      :submitting="submitting"
      :failed="saveError"
      :unclear="unclear"
      :opening="opening"
      :refusal="refusal"
      @close="dismissSettlement"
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

.loading {
  padding: 32px 0;
  color: var(--muted);
  font-size: 13px;
  text-align: center;
}

.retry {
  width: 100%;
  min-height: 48px;
}

.warning {
  background: var(--warn-soft);
  color: #8a4207;
}

[role='status'],
.over {
  display: flex;
  align-items: center;
  gap: 10px;
  margin-bottom: 12px;
}

.saved {
  border: 1px dashed #d5d9e0;
  background: #f7f8fa;
  font-weight: 600;
}

.saved :deep(.icon) {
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

.balances-common,
.balances-dollars {
  margin-bottom: 12px;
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
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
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
