import { useI18n } from 'vue-i18n'
import { useViewer } from '../../composables/useViewer'
import { debtPhrase, type DebtPhrase } from '../../lib/debtWording'
import { formatMoney } from '../../lib/money'
import type { HistoryRowModel } from './history'

/** What the list and the detail of an entry both say about it. */
export function useRowWording() {
  const { t } = useI18n()
  const { me } = useViewer()

  /** What it was for. Only a property's group is named: "Otros" says nothing. */
  function purpose(row: HistoryRowModel): string | undefined {
    if (row.category) {
      const { group, name } = row.category
      return group === 'other' ? name : `${t(`categories.groups.${group}`)} · ${name}`
    }
    if (row.concept) return row.concept
    if (row.isPurchase) return t('history.purchase')
    return row.isWithdrawal ? t('history.withdrawal') : undefined
  }

  function figures(row: HistoryRowModel): string[] {
    const sign = row.sign ? { in: '+\u00a0', out: '−\u00a0' }[row.sign] : ''
    return row.amounts.map(({ minor, currency }) => `${sign}${formatMoney(minor, currency)}`)
  }

  /** A purchase is known by its dollars; its detail says what they cost. */
  function amount(row: HistoryRowModel): string {
    return row.isPurchase ? (figures(row)[0] ?? '') : figures(row).join(' · ')
  }

  /** What it did to the debt. The opening states where the debt starts, so it changes none. */
  function debtChanges(row: HistoryRowModel): DebtPhrase[] {
    const { debtBefore } = row
    if (row.voided || row.isOpening || !debtBefore) return []
    return (row.effects ?? []).flatMap(
      ({ minor, currency }) => debtPhrase(t, me.value, debtBefore[currency], minor, currency) ?? [],
    )
  }

  return { purpose, amount, debtChanges }
}
