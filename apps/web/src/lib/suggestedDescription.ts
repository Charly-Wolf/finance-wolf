// By account code, which never changes, unlike the name of a category or concept.
const monthly: Record<string, string> = {
  'P:Rent-Ezeiza2': 'rent',
  'P:Pension': 'pension',
  'P:BankInterest': 'interest',
  // The lawn category, created in the app.
  'Expense:d2795da3-6f25-4826-a9cf-664b10ca8a08': 'lawn',
  'P:Sierra:Coop-Electric': 'electricity',
  'P:Sierra:Water': 'water',
  'P:Sierra:Muni': 'abl',
  'C:Ezeiza:Municipal': 'municipal',
  'C:Tax:Monotributo': 'monotributo',
  'Expense:Phone': 'phone',
  'Expense:BankFees': 'bankFees',
}
const yearly: Record<string, string> = { 'P:Sierra:ARBA': 'arbaSierra', 'C:ARBA': 'arbaEzeiza' }

/** What a movement of this category or concept is usually called; most have no such name. */
export function suggestedDescription(code: string | undefined, date: string) {
  if (!code || !date) return undefined
  const account = code.replace(/:USD$/, '')
  const year = date.slice(0, 4)
  if (yearly[account]) return { key: yearly[account], period: year }
  const key = monthly[account]
  return key ? { key, period: `${date.slice(5, 7)}/${year.slice(2)}` } : undefined
}
