export function parseArgAmount(text: string): number {
  if (!/^\d{1,3}(\.\d{3})*,\d{2}$|^\d+,\d{2}$/.test(text)) {
    throw new Error(`Invalid amount: "${text}"`)
  }
  return Number(text.replace(/\./g, '').replace(',', ''))
}

export function parseArgDate(text: string): string {
  const m = /^(\d{2})\/(\d{2})\/(\d{4})$/.exec(text)
  if (!m) throw new Error(`Invalid date: "${text}"`)
  return `${m[3]}-${m[2]}-${m[1]}`
}

type Groups = [string, string, string, string]

export function requireMatch(text: string, pattern: RegExp, what: string): Groups {
  const m = pattern.exec(text)
  if (!m) throw new Error(`Could not find ${what}`)
  return [m[0], m[1] ?? '', m[2] ?? '', m[3] ?? '']
}
