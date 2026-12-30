export { todayInBuenosAires } from '@finance-wolf/shared'
export function currentPeriod(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
  }).formatToParts(now)
  const year = parts.find((part) => part.type === 'year')?.value
  const month = parts.find((part) => part.type === 'month')?.value
  if (!year || !month) throw new Error('Could not determine obligation period')
  return `${year}-${month}`
}

export function shiftPeriod(period: string, offset: number): string {
  const [yearText, monthText] = period.split('-')
  const year = Number(yearText)
  const month = Number(monthText)
  const index = year * 12 + month - 1 + offset
  const shiftedYear = Math.floor(index / 12)
  const shiftedMonth = (index % 12) + 1
  return `${shiftedYear.toString().padStart(4, '0')}-${shiftedMonth.toString().padStart(2, '0')}`
}

/** A day inside a month already named: "28 de diciembre". */
export function dayLabel(date: string): string {
  const [month = ''] = monthLabel(date.slice(0, 7)).split(' ')
  return `${Number(date.slice(8))} de ${month.toLocaleLowerCase('es-AR')}`
}

export function monthLabel(period: string): string {
  const label = new Intl.DateTimeFormat('es-AR', {
    timeZone: 'UTC',
    month: 'long',
    year: 'numeric',
  }).format(new Date(`${period}-01T00:00:00Z`))
  return label.charAt(0).toUpperCase() + label.slice(1)
}

/** A month named inside a sentence, which in Spanish is lower case: "noviembre". */
export function monthInSentence(period: string, today: string = currentPeriod()): string {
  const label = monthLabel(period).toLocaleLowerCase('es-AR')
  return period.slice(0, 4) === today.slice(0, 4) ? (label.split(' ')[0] ?? label) : label
}

export function shortMonthLabel(period: string): string {
  const label = new Intl.DateTimeFormat('es-AR', { timeZone: 'UTC', month: 'short' })
    .format(new Date(`${period}-01T00:00:00Z`))
    .replace('.', '')
  return label.charAt(0).toUpperCase() + label.slice(1)
}

export function shortDate(date: string): string {
  return `${Number(date.slice(8))} ${shortMonthLabel(date.slice(0, 7)).toLocaleLowerCase('es-AR')}`
}

function dayNumber(date: string): number {
  const [year = 0, month = 0, day = 0] = date.split('-').map(Number)
  // Count years from March so that the leap day falls at the end.
  const shiftedYear = month > 2 ? year : year - 1
  const shiftedMonth = (month + 9) % 12
  return (
    365 * shiftedYear +
    Math.floor(shiftedYear / 4) -
    Math.floor(shiftedYear / 100) +
    Math.floor(shiftedYear / 400) +
    Math.floor((153 * shiftedMonth + 2) / 5) +
    day
  )
}

export function daysUntil(date: string, today: string): number {
  return dayNumber(date) - dayNumber(today)
}

export function previousDay(date: string): string {
  const day = Number(date.slice(8))
  if (day === 1) return monthBounds(shiftPeriod(date.slice(0, 7), -1)).to
  return `${date.slice(0, 8)}${String(day - 1).padStart(2, '0')}`
}

/** First and last day of a `YYYY-MM` period. */
export function monthBounds(period: string): { from: string; to: string } {
  const year = Number(period.slice(0, 4))
  const month = Number(period.slice(5))
  const leapYear = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
  const days = [31, leapYear ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1]
  return { from: `${period}-01`, to: `${period}-${days}` }
}

/** `shortDate` with the year. */
export const fullDate = (date: string) => `${shortDate(date)} ${date.slice(0, 4)}`

/** `DD/MM/YYYY`. */
export const numericDate = (date: string) => date.split('-').reverse().join('/')

/** A day with its whole month and the year: "31 diciembre 2026". */
export const dayTitle = (date: string) =>
  `${dayLabel(date).replace(' de ', ' ')} ${date.slice(0, 4)}`
