import { describe, expect, it } from 'vitest'
import { parseMovement, type MessageAccount } from './parse-movement'

const account = (
  code: string,
  kind: MessageAccount['kind'],
  owner: MessageAccount['owner'],
  currency: MessageAccount['currency'],
  name?: string,
): MessageAccount => ({ id: code, code, kind, owner, currency, archived: false, name })

const accounts: MessageAccount[] = [
  account('P:BancoNacion:ARS', 'asset', 'P', 'ARS'),
  account('P:BancoNacion:USD:Shared', 'asset', 'P', 'USD'),
  account('C:BancoNacion:USD:Carlos', 'asset', 'C', 'USD'),
  account('D:BancoNacion:USD:Daniela', 'asset', 'D', 'USD'),
  account('C:Galicia:ARS', 'asset', 'C', 'ARS'),
  account('C:Galicia:USD', 'asset', 'C', 'USD'),
  account('C:MercadoPago:ARS', 'asset', 'C', 'ARS'),
  account('D:Unreconciled:ARS', 'asset', 'D', 'ARS'),
  account('Lawn', 'expense', null, 'ARS', 'Corte de pasto'),
  account('Water', 'expense', null, 'ARS', 'Agua'),
  account('Power', 'expense', null, 'ARS', 'Luz'),
  account('Rent', 'income', null, 'ARS', 'Alquiler Ezeiza'),
  account('Pension', 'income', null, 'ARS', 'Pensión'),
]

const parse = (text: string, author: 'C' | 'D' = 'C') =>
  parseMovement(text, { today: '2027-01-02', author, accounts })

describe('the messages of the owner', () => {
  it('reads a dollar purchase and gives the dollars to whoever is named as buying', () => {
    expect(parse('daniela compro dolares ayer por 300 usd con 600000 ars')).toEqual({
      kind: 'fx',
      date: '2027-01-01',
      usdMinor: 30_000,
      arsMinor: 60_000_000,
      rate: '2000',
      forWhom: 'D',
      missing: [],
      doubtful: [],
    })
  })

  it('takes what Daniela paid in pesos from the common account', () => {
    expect(parse('daniela pago corte de pasto hoy por 50000 ars (para los dos)')).toEqual({
      kind: 'expense',
      date: '2027-01-02',
      amountMinor: 5_000_000,
      currency: 'ARS',
      forWhom: 'both',
      accountId: 'P:BancoNacion:ARS',
      categoryAccountId: 'Lawn',
      missing: [],
      doubtful: [],
    })
  })

  it('does not guess the account, the category or whom an expense is for', () => {
    expect(parse('carlos pago 50 usd hoy para teclado thomann')).toEqual({
      kind: 'expense',
      date: '2027-01-02',
      amountMinor: 5_000,
      currency: 'USD',
      missing: ['forWhom', 'account', 'category'],
      doubtful: [],
    })
  })

  it.each([
    ['ayer cobramos alquiler de la casa de ezeiza por 750000 ars', '2027-01-01', 75e6, 'Rent'],
    ['hoy cobramos pension de diciembre por 600000 ars', '2027-01-02', 60e6, 'Pension'],
  ])('reads the income in "%s"', (text, date, amountMinor, categoryAccountId) => {
    expect(parse(text)).toEqual({
      kind: 'income',
      date,
      amountMinor,
      currency: 'ARS',
      accountId: 'P:BancoNacion:ARS',
      categoryAccountId,
      missing: [],
      doubtful: [],
    })
  })
})

describe('a category said by its first word', () => {
  it('is enough when only one starts that way', () => {
    expect(parse('Ayer cobramos el alquiler, 450000 pesos')).toMatchObject({
      categoryAccountId: 'Rent',
      missing: [],
      doubtful: [],
    })
  })

  it('is left to be asked when two start that way', () => {
    const flat = account('Flat', 'income', null, 'ARS', 'Alquiler departamento')
    const result = parseMovement('cobramos el alquiler, 450000 pesos', {
      today: '2027-01-02',
      author: 'C',
      accounts: [...accounts, flat],
    })
    expect(result?.categoryAccountId).toBeUndefined()
    expect(result?.doubtful).toEqual(['category'])
  })
})

describe('other ways of saying it', () => {
  it.each([
    'compré 100 dólares a 1500 ayer',
    'AYER COMPRE 100 USD A 1.500',
    'ayer compré cien dólares a mil quinientos',
    'Compré u$s 100 a $1500, ayer.',
    'ayer cambié 150 mil pesos por 100 dólares',
  ])('reads the same purchase in "%s"', (text) => {
    expect(parse(text)).toMatchObject({
      kind: 'fx',
      date: '2027-01-01',
      usdMinor: 10_000,
      arsMinor: 15_000_000,
      rate: '1500',
    })
  })

  it.each([
    ['500 mil', 50_000_000],
    ['quinientos mil', 50_000_000],
    ['1,5 millones', 150_000_000],
    ['dos millones trescientos mil', 230_000_000],
    ['veinticinco mil quinientos', 2_550_000],
    ['treinta y dos mil', 3_200_000],
    ['$ 12.345,50', 1_234_550],
    ['2 millones 500 mil', 250_000_000],
  ])('reads the amount "%s"', (amount, amountMinor) => {
    expect(parse(`pagué ${amount} pesos de agua`)).toMatchObject({ amountMinor, currency: 'ARS' })
  })

  it.each([
    ['anteayer', '2026-12-31'],
    ['antes de ayer', '2026-12-31'],
    ['el 28', '2026-12-28'],
    ['el 30 de diciembre', '2026-12-30'],
    ['el 2/1', '2027-01-02'],
  ])('reads the date "%s"', (words, date) => {
    expect(parse(`${words} pagué 100 pesos de luz`)).toMatchObject({ date, amountMinor: 10_000 })
  })

  it('reports an unsaid date and currency as missing', () => {
    const result = parse('pagué 100 de luz')
    expect(result?.date).toBeUndefined()
    expect(result?.currency).toBeUndefined()
    expect(result?.missing).toEqual(expect.arrayContaining(['date', 'currency']))
  })

  it.each([
    ['C', 'C'],
    ['D', 'D'],
  ] as const)('reads "para mí" written by %s', (author, forWhom) => {
    expect(parse('pagué 100 pesos de luz para mí', author)).toMatchObject({ forWhom })
  })

  it('reads the person and the bank named', () => {
    expect(parse('pagué con mercado pago 100 pesos de luz para Dani')).toMatchObject({
      forWhom: 'D',
      accountId: 'C:MercadoPago:ARS',
    })
  })

  it('leaves the account of Carlos unsaid', () => {
    expect(parse('pagué 100 pesos de luz')?.missing).toContain('account')
  })

  it('does not take the "dos" of "para los dos" for an amount', () => {
    expect(parse('compré 100 dólares a 1500 para los dos')).toMatchObject({
      usdMinor: 10_000,
      arsMinor: 15_000_000,
      forWhom: 'both',
    })
    expect(parse('pagué 500 para los dos')).toMatchObject({ amountMinor: 50_000 })
  })

  it('keeps the "dos" of an amount that follows "los"', () => {
    expect(parse('pagué los dos mil de luz')).toMatchObject({ amountMinor: 200_000 })
  })

  it.each([
    ['daniela compró 100 dólares a 1500', 'D'],
    ['carlos compro 100 dolares a 1500', 'C'],
    ['daniela compró 100 dólares a 1500 para carlos', 'C'],
    ['daniela compró 100 dólares a 1500 para los dos', 'both'],
    ['compré 100 dólares a 1500', undefined],
  ])('gives the dollars to whoever is named as buying them: %s', (text, forWhom) => {
    expect(parse(text)?.forWhom).toBe(forWhom)
  })

  it('names nobody when both are named as buying them', () => {
    const found = parse('carlos y daniela compraron dólares, 200 usd con 300000 ars')
    expect(found?.forWhom).toBeUndefined()
    expect(parse('carlos y daniela compro 200 usd con 300000 ars')?.forWhom).toBeUndefined()
  })

  it.each([
    'saqué quinientos mil pesos para comprar de ahí la mitad de dólares para carlos',
    'saqué 500 mil pesos para comprar dólares',
    'retiré 500.000 pesos y compré dólares para mí, la mitad',
  ])('reads pesos withdrawn to buy dollars with half of them: %s', (text) => {
    const found = parse(text)
    expect(found).toMatchObject({ kind: 'fx', withdrawnMinor: 50_000_000 })
    expect(found?.arsMinor).toBeUndefined()
    expect(found?.forWhom).toBeUndefined()
  })

  it.each([
    ['daniela sacó 500000 pesos de la cuenta común para comprar 200 dólares hoy', 'C'],
    ['daniela sacó 500000 pesos de la cuenta común para comprar 200 dólares hoy', 'D'],
    ['daniela transfirió 500000 pesos a su galicia y me pasó 200 dólares', 'C'],
    ['daniela pasó 500 mil pesos a su galicia y compró 200 dólares', 'C'],
    ['transferí 500000 pesos a mi galicia y te pasé 200 dólares', 'D'],
    ['transferí 500000 pesos a mi galicia y le pasé 200 dólares a carlos', 'D'],
  ] as const)('reads the pesos Daniela took out, half of them for dollars: %s (%s)', (text, by) => {
    const found = parse(text, by)
    expect(found).toMatchObject({ kind: 'fx', withdrawnMinor: 50_000_000, usdMinor: 20_000 })
    expect(found?.arsMinor).toBeUndefined()
    expect(found?.forWhom).toBeUndefined()
    expect(found?.doubtful).toEqual([])
  })

  it.each([
    'daniela compró 200 dólares por 250000 pesos',
    'daniela sacó 500000 pesos para comprar 200 dólares para daniela',
  ])('still gives Daniela the dollars that are hers: %s', (text) => {
    expect(parse(text)).toMatchObject({ kind: 'fx', forWhom: 'D' })
  })

  it.each([
    ['daniela me pasó 200 dólares', 'C'],
    ['daniela transfirió 500000 pesos a su galicia', 'C'],
    ['le pasé 50000 pesos a carlos', 'D'],
    ['carlos transfirió 500000 pesos a su galicia y me pasó 200 dólares', 'D'],
    ['le pasé 300000 pesos para comprar dólares', 'D'],
    ['daniela me pasó 500000 pesos para comprar 200 dólares', 'C'],
    ['te pasé 500000 pesos para comprar 200 dólares', 'D'],
  ] as const)('does not take other money between them as a purchase: %s (%s)', (text, by) => {
    expect(parse(text, by)).toBeUndefined()
  })

  it('takes the pesos withdrawn as paid when all the dollars are for one', () => {
    const found = parse('saqué 500 mil pesos para comprar 300 dólares para daniela')
    expect(found).toMatchObject({ kind: 'fx', arsMinor: 50_000_000, forWhom: 'D' })
    expect(found?.withdrawnMinor).toBeUndefined()
  })

  it("does not take Carlos's own withdrawal as Daniela's", () => {
    const found = parse('daniela me pasó 200 dólares y saqué 50000 pesos de la cuenta común')
    expect(found).toMatchObject({ kind: 'transfer', doubtful: ['amount'] })
  })

  it('leaves unnamed the dollars someone bought for the writer', () => {
    expect(parse('daniela me compró 500 dólares por 170 mil pesos')?.forWhom).toBeUndefined()
    expect(parse('carlos me compró 500 dólares por 170 mil pesos', 'D')?.forWhom).toBe('C')
  })

  it.each([
    'saqué 200 dólares de la cuenta para comprar un teclado',
    'saqué 200 dólares que compré ayer',
  ])('does not take dollars withdrawn as dollars bought: %s', (text) => {
    expect(parse(text)?.kind).not.toBe('fx')
  })

  it.each([
    'saqué 500 mil pesos para comprarme dólares',
    'saqué 500 mil pesos para comprarle 100 dólares',
    'saqué 500 mil pesos para cambiar a dólares',
  ])('reads other ways of saying what the withdrawal was for: %s', (text) => {
    expect(parse(text)).toMatchObject({ kind: 'fx', withdrawnMinor: 50_000_000 })
  })

  it.each([
    'compré 100 dólares a 1500 la mitad cada uno',
    'compré 100 dólares a 1500, la mitad para cada uno',
  ])('gives half of the dollars to each: %s', (text) => {
    expect(parse(text)).toMatchObject({ forWhom: 'both', usdMinor: 10_000, arsMinor: 15_000_000 })
  })

  it('reads a purchase said in the present', () => {
    expect(parse('daniela me compra 500 dólares por 170 mil pesos')).toMatchObject({
      kind: 'fx',
      arsMinor: 17_000_000,
    })
  })

  it('reports two possible amounts', () => {
    const result = parse('pagué 100 o 200 pesos de luz')
    expect(result?.amountMinor).toBeUndefined()
    expect(result?.doubtful).toEqual(['amount'])
  })

  it('reports two possible categories', () => {
    const result = parse('pagué 100 pesos de luz y agua')
    expect(result?.categoryAccountId).toBeUndefined()
    expect(result?.doubtful).toEqual(['category'])
  })

  it('reads money taken from the common account', () => {
    expect(parse('saqué 40 mil pesos de la común')).toMatchObject({
      kind: 'transfer',
      amountMinor: 4_000_000,
      forWhom: 'C',
      accountId: 'P:BancoNacion:ARS',
    })
  })

  it('finds the name after a word ending in "a" or "de"', () => {
    expect(parse('la dani pago 100 pesos de luz')?.accountId).toBe('P:BancoNacion:ARS')
  })

  it('reads a purchase with the currency before each amount', () => {
    expect(parse('compre usd 300 $600.000')).toMatchObject({ usdMinor: 30_000, rate: '2000' })
  })

  it('does not take the start of an amount as a day', () => {
    const result = parse('pague el 12.000 del gas en pesos')
    expect(result?.date).toBeUndefined()
    expect(result?.amountMinor).toBe(1_200_000)
  })

  it.each(['', 'hola, como estás?', 'nos vemos el 5', 'le pagué 100 pesos a Daniela'])(
    'gives no movement for "%s"',
    (text) => {
      expect(parse(text)).toBeUndefined()
    },
  )
})
