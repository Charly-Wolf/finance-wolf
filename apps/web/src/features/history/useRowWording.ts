import { useI18n } from 'vue-i18n'
import { useViewer } from '../../composables/useViewer'
import { debtPhrase, type DebtPhrase } from '../../lib/debtWording'
import { formatMoney } from '../../lib/money'
import type { HistoryRowModel } from './history'

/** What the list and the detail of an entry both say about it. */
export function useRowWording() {
  const { t } = useI18n()
  const { me, otherName, fromMe } = useViewer()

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

  /** For whom it was, in the words of the form: what is the viewer's is "Mío". */
  function splitName(row: HistoryRowModel): string | undefined {
    const { split } = row
    if (!split) return undefined
    if (split === 'shared') return t('history.split.shared')
    return (split === 'carlos') === (me.value === 'C')
      ? t('history.split.mine')
      : t('history.split.theirs', { name: otherName.value })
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

  /** Where the debt starts, which the opening states also when there is none. */
  function openingDebt(row: HistoryRowModel): { text: string; tone: string }[] {
    if (row.voided || !row.isOpening || row.beforeOpening === 'included' || !row.effects) return []
    if (row.effects.length === 0) return [{ text: t('history.opening.none'), tone: 'same' }]
    return row.effects.map(({ minor, currency }) => ({
      text: t(`history.opening.${fromMe(minor) > 0 ? 'theirs' : 'mine'}`, {
        amount: formatMoney(Math.abs(minor), currency),
        name: otherName.value,
      }),
      tone: fromMe(minor) > 0 ? 'up' : 'down',
    }))
  }

  return { purpose, splitName, amount, debtChanges, openingDebt }
}
