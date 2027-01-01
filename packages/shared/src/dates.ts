/** Today as a plain date (`YYYY-MM-DD`) where bills and entries are dated. */
export function todayInBuenosAires(now = new Date()): string {
  const parts = new Intl.DateTimeFormat('en-US', {
    timeZone: 'America/Argentina/Buenos_Aires',
    year: 'numeric',
    month: '2-digit',
    day: '2-digit',
  }).formatToParts(now)
  const part = (type: string) => parts.find((item) => item.type === type)?.value
  const year = part('year')
  const month = part('month')
  const day = part('day')
  if (!year || !month || !day) throw new Error('Could not determine the Buenos Aires date')
  return `${year}-${month}-${day}`
}

/** A plain date some days later, or earlier with a negative `offset`, without JS `Date`. */
export function shiftDay(date: string, offset: number): string {
  let year = Number(date.slice(0, 4))
  let month = Number(date.slice(5, 7))
  let day = Number(date.slice(8)) + offset
  const length = () => {
    const leap = year % 4 === 0 && (year % 100 !== 0 || year % 400 === 0)
    return [31, leap ? 29 : 28, 31, 30, 31, 30, 31, 31, 30, 31, 30, 31][month - 1] ?? 31
  }
  while (day < 1) {
    month -= 1
    if (month === 0) [year, month] = [year - 1, 12]
    day += length()
  }
  while (day > length()) {
    day -= length()
    month += 1
    if (month === 13) [year, month] = [year + 1, 1]
  }
  const two = (value: number) => String(value).padStart(2, '0')
  return `${String(year).padStart(4, '0')}-${two(month)}-${two(day)}`
}
