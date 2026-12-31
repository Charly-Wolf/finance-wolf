import {
  PERSON_NAMES,
  type MovementFilter,
  type MovementPage,
  type Split,
} from '@finance-wolf/shared'
import { fullDate, monthLabel } from '../../lib/dates'

export type FilterOptions = Pick<MovementPage, 'months' | 'categories' | 'concepts'>

export type Translate = (key: string) => string

/** "5 dic 2026", "Diciembre 2026", or the year alone. */
export function periodLabel(period: string): string {
  if (period.length === 10) return fullDate(period)
  return period.length === 4 ? period : monthLabel(period).replace(' de ', ' ')
}

/** Only a property's group is named: "Otros" says nothing. */
export function categoryLabel(
  t: Translate,
  { group, groupName, name }: { group: string; name: string; groupName?: string | undefined },
): string {
  return group === 'other' || !groupName ? name : `${groupName} · ${name}`
}

/** One label per active filter, each with what is left once it is removed. */
export function activeFilters(
  t: Translate,
  filter: MovementFilter,
  options: FilterOptions | undefined,
): { label: string; rest: MovementFilter; split?: Split }[] {
  const { period, type, person, category, concept, voided } = filter
  const active: { label: string; rest: MovementFilter; split?: Split }[] = []
  const without = (...keys: (keyof MovementFilter)[]) =>
    Object.fromEntries(
      Object.entries(filter).filter(([key]) => !keys.includes(key as keyof MovementFilter)),
    ) as MovementFilter
  const add = (label: string | undefined, ...keys: (keyof MovementFilter)[]) => {
    if (label) active.push({ label, rest: without(...keys) })
  }

  if (period) add(periodLabel(period), 'period')
  // A category or a concept goes with its type.
  if (type) add(t(`history.filters.${type}`), 'type', 'category', 'concept')
  if (category) {
    const found = options?.categories.find(({ id }) => id === category)
    add(found && categoryLabel(t, found), 'category')
  }
  if (concept) add(options?.concepts.find(({ id }) => id === concept)?.name, 'concept')
  if (person) {
    const label =
      person === 'shared'
        ? t('history.split.shared')
        : PERSON_NAMES[person === 'carlos' ? 'C' : 'D']
    active.push({ label, rest: without('person'), split: person })
  }
  if (voided) add(t('history.withVoided'), 'voided')
  return active
}
