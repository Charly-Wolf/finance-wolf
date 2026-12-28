// The review report. It holds real data: it is written to a file, never printed.
import {
  buildPreset,
  calculateIouDeltas,
  type IouDeltas,
} from '../../packages/shared/src/ledger.ts'
import { accounts } from './accounts.ts'
import type { EventStatus, ImportEvent } from './events.ts'
import type { WrittenCheck } from './sheet.ts'

export const statuses: readonly EventStatus[] = ['ready', 'open', 'skipped', 'unresolved']

export const countByStatus = (events: readonly ImportEvent[]) =>
  statuses.map((status) => [status, events.filter((e) => e.status === status).length] as const)

/** What Daniela owes Carlos from the ready events, with the real ledger rules. */
export function iouTotals(events: readonly ImportEvent[]): IouDeltas {
  const totals: IouDeltas = { ARS: 0, USD: 0, EUR: 0 }
  for (const event of events) {
    if (event.status !== 'ready') continue
    const { amountMinor, responsible, fundingAccountCode, expenseAccountCode } = event
    if (!amountMinor || !responsible || !fundingAccountCode || !expenseAccountCode) {
      throw new Error(`Ready event at ${event.source.tab} ${event.source.row} is incomplete`)
    }
    const transaction = buildPreset({
      preset: responsible === 'C' ? 'mine' : 'hers',
      amountMinor,
      currency: event.currency,
      fundingAccountId: fundingAccountCode,
      categoryAccountId: expenseAccountCode,
    })
    const delta = calculateIouDeltas(transaction, accounts)
    totals[event.currency] += delta[event.currency]
    if (!Number.isSafeInteger(totals[event.currency])) {
      throw new Error('IOU total exceeds the safe integer range')
    }
  }
  return totals
}

function decimal(minor: number): string {
  const digits = String(Math.abs(minor)).padStart(3, '0')
  return `${minor < 0 ? '-' : ''}${digits.slice(0, -2)}.${digits.slice(-2)}`
}

const cell = (text: string) => text.replaceAll('|', '\\|').replace(/\s*[\r\n]+\s*/g, ' ')

const table = (header: readonly string[], rows: readonly (readonly string[])[]) =>
  [header, header.map(() => '---'), ...rows]
    .map((row) => `| ${row.map(cell).join(' | ')} |`)
    .join('\n')

const tabsOf = (events: readonly ImportEvent[]) => [...new Set(events.map((e) => e.source.tab))]

function tabTable(events: readonly ImportEvent[]): string {
  return table(
    ['Tab', ...statuses],
    tabsOf(events).map((tab) => [
      tab,
      ...countByStatus(events.filter((e) => e.source.tab === tab)).map(([, n]) => String(n)),
    ]),
  )
}

/** The IOU tabs as written: unmatched, so not to be added to the ready events. */
function writtenIou(events: readonly ImportEvent[]): string {
  const totals = new Map<string, number>()
  for (const { source, status, iouMinor } of events) {
    if (status === 'skipped' || iouMinor === undefined) continue
    const total = (totals.get(source.tab) ?? 0) + iouMinor
    if (!Number.isSafeInteger(total)) throw new Error('IOU total exceeds the safe integer range')
    totals.set(source.tab, total)
  }
  if (totals.size === 0) return 'None.'
  return table(
    ['Tab', 'Daniela owes Carlos (ARS)'],
    [...totals].map(([tab, minor]) => [tab, decimal(minor)]),
  )
}

function amountText(event: ImportEvent): string {
  const minor = event.iouMinor ?? event.amountMinor
  if (minor === undefined) return event.raw.amount ?? ''
  const { principalMinor, interestMinor } = event
  const parts =
    principalMinor !== undefined && interestMinor !== undefined
      ? ` (principal ${decimal(principalMinor)} + interest ${decimal(interestMinor)})`
      : ''
  return `${decimal(minor)} ${event.currency}${parts}`
}

function checkTable(checks: readonly WrittenCheck[]): string {
  if (checks.length === 0) return 'None.'
  return table(
    ['Tab', 'Line', 'Written', 'From the events', 'Matches'],
    checks.map((c) => [
      c.tab,
      c.label,
      decimal(c.writtenMinor),
      decimal(c.eventsMinor),
      c.writtenMinor === c.eventsMinor ? 'yes' : 'NO',
    ]),
  )
}

function eventTable(events: readonly ImportEvent[]): string {
  if (events.length === 0) return 'None.'
  return table(
    ['Source', 'Concept', 'Period', 'Amount', 'Split', 'Reasons', 'Flags', 'Note'],
    events.map((event) => [
      `${event.source.tab} ${event.source.row}`,
      event.concept,
      event.period ?? event.raw.period ?? '',
      amountText(event),
      event.split ? `${event.split.total} / ${event.split.divisor}` : '',
      event.reasons.join('; '),
      event.flags.join(', '),
      event.note ?? '',
    ]),
  )
}

function missingAccounts(events: readonly ImportEvent[]): string {
  const covered = new Set(
    [...accounts.values()].filter((a) => a.kind === 'expense').map((a) => a.currency),
  )
  const missing = new Set(
    events
      .filter((e) => e.status !== 'skipped' && !e.kind && !covered.has(e.currency))
      .map((e) => e.currency),
  )
  if (missing.size === 0) return 'None.'
  return [...missing].map((currency) => `- An expense account in ${currency}.`).join('\n')
}

export function renderReport(
  events: readonly ImportEvent[],
  cutoff: string,
  checks: readonly WrittenCheck[] = [],
): string {
  const totals = iouTotals(events)
  return [
    '# Import report',
    `Cutoff: ${cutoff}. Sierra, IOU, settlement, arrears, Carlos and dollar tabs; nothing has been written to the ledger.`,
    'In the IOU tabs and worksheets an amount is the change in what Daniela owes Carlos.',
    '## Events',
    table(
      ['Status', 'Count'],
      countByStatus(events).map(([status, count]) => [status, String(count)]),
    ),
    '## Events per tab',
    tabTable(events),
    '## IOU written in the IOU tabs and worksheets',
    'As the sheet has it, before matching with Sierra. Not a balance.',
    writtenIou(events),
    '## Written totals',
    'Worksheet differences are in her favour.',
    checkTable(checks),
    '## IOU of the ready events',
    'Positive: Daniela owes Carlos. Partial: not the balance until every tab is read and matched.',
    table(
      ['Currency', 'Daniela owes Carlos'],
      Object.entries(totals).map(([currency, minor]) => [currency, decimal(minor)]),
    ),
    '## Missing accounts',
    missingAccounts(events),
    '## Unresolved',
    eventTable(events.filter((e) => e.status === 'unresolved')),
    '## Skipped',
    eventTable(events.filter((e) => e.status === 'skipped')),
    '## Flagged',
    eventTable(events.filter((e) => e.flags.length > 0)),
    '',
  ].join('\n\n')
}
