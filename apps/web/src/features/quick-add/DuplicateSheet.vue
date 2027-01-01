<script setup lang="ts">
import type { ListedTransaction } from '@finance-wolf/shared'
import { computed } from 'vue'
import { useI18n } from 'vue-i18n'
import AppIcon from '../../components/AppIcon.vue'
import BottomSheet from '../../components/BottomSheet.vue'
import { useViewer } from '../../composables/useViewer'
import { accountMessage } from '../../lib/accounts'
import type { Account } from '../../lib/api'
import { fullDate } from '../../lib/dates'
import { formatMoney } from '../../lib/money'

/** The stored entry that the one being saved looks like. */
const props = defineProps<{ entry: ListedTransaction; date: string; accounts: Account[] }>()
const emit = defineEmits<{ keep: []; save: [] }>()
const { t } = useI18n()
const { me } = useViewer()

/** The accounts of the entry, with what each one got or paid. */
const lines = computed(() =>
  props.entry.postings.flatMap((posting) => {
    const account = props.accounts.find(({ id }) => id === posting.accountId)
    return account ? [{ ...posting, account }] : []
  }),
)
const money = computed(() => lines.value.filter(({ account }) => account.kind === 'asset'))

const icon = computed(() => {
  const icons = { expense: 'trendDown', income: 'trendUp', fx: 'usd-purchase' } as const
  return icons[props.entry.kind as keyof typeof icons] ?? 'swap'
})

const title = computed(() => {
  const named = lines.value.find(({ account }) => account.category ?? account.concept)?.account
  return named?.category?.name ?? named?.concept?.name ?? props.entry.description
})

/** Where the money left from, or arrived to; both for a transfer, which the sheet lists in order. */
const where = computed(() => {
  const { kind } = props.entry
  return money.value
    .filter(({ amountMinor }) =>
      kind === 'transfer' ? true : kind === 'income' ? amountMinor > 0 : amountMinor < 0,
    )
    .sort((a, b) => a.amountMinor - b.amountMinor)
    .map(({ account }) => {
      const message = accountMessage('history', account.code, me.value)
      return message ? t(message) : account.code
    })
    .join(' → ')
})

/** The dollars of a purchase; the money that moved for anything else. */
const amount = computed(() => {
  const line =
    props.entry.kind === 'fx'
      ? money.value.find((item) => item.currency === 'USD' && item.amountMinor > 0)
      : money.value[0]
  return line ? formatMoney(Math.abs(line.amountMinor), line.currency) : ''
})
</script>

<template>
  <BottomSheet labelledby="duplicate-title" @close="emit('keep')">
    <h3 id="duplicate-title">{{ t('duplicate.title') }}</h3>
    <p>{{ t('duplicate.similar') }}</p>
    <div class="entry" data-testid="duplicate-entry">
      <AppIcon :name="icon" :class="entry.kind" />
      <div class="what">
        <strong>{{ title }}</strong>
        <small>{{ fullDate(entry.date) }} · {{ where }}</small>
      </div>
      <strong class="amount">{{ amount }}</strong>
    </div>
    <p>{{ t('duplicate.yours', { date: fullDate(date) }) }}</p>
    <button type="button" data-testid="duplicate-keep" @click="emit('keep')">
      <AppIcon name="close" />
      {{ t('duplicate.keep') }}
    </button>
    <button type="button" class="save" data-testid="duplicate-save" @click="emit('save')">
      <AppIcon name="plus" />
      {{ t('duplicate.save') }}
    </button>
  </BottomSheet>
</template>

<style scoped>
h3,
p {
  margin: 0;
}

h3 {
  font-size: var(--font-xl);
}

p,
small {
  color: var(--muted);
  font-size: var(--font-m);
}

.entry {
  display: flex;
  align-items: center;
  gap: 10px;
  border: 1px solid var(--line);
  border-radius: var(--radius-control);
  padding: 10px 12px;
}

.icon {
  flex: none;
  width: 18px;
  height: 18px;
}

.icon.expense {
  color: var(--bad-text);
}

.icon.income {
  color: var(--ok);
}

.what {
  display: flex;
  flex: 1;
  min-width: 0;
  flex-direction: column;
  overflow-wrap: anywhere;
}

.amount {
  white-space: nowrap;
  font-variant-numeric: tabular-nums;
}

button {
  border: 1px solid var(--line);
  border-radius: var(--radius-panel);
  background: var(--card);
  padding: 14px;
  color: var(--text);
  font: inherit;
  font-size: var(--font-l);
  font-weight: 700;
}

button {
  display: flex;
  align-items: center;
  justify-content: center;
  gap: 8px;
}

button .icon {
  width: 18px;
  height: 18px;
}

.save {
  border-color: var(--brand);
  background: var(--brand);
  color: var(--on-fill);
}
</style>
