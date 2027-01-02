import { describe, expect, it } from 'vitest'
import { accountBrand, accountKey, accountMessage, commonFirst } from './accounts'

describe('the name of Daniela’s pesos', () => {
  it.each(['quickAdd', 'balances', 'history', 'opening', 'obligations'])(
    'is her Galicia on %s, from the viewer’s side',
    (screen) => {
      expect(accountMessage(screen, 'D:Unreconciled:ARS', 'C')).toBe('danielaPesos.theirs')
      expect(accountMessage(screen, 'D:Unreconciled:ARS', 'D')).toBe('danielaPesos.mine')
      expect(accountMessage(screen, 'D:Unreconciled:USD', 'C')).toBe(
        `${screen}.accounts.danielaUnreconciled`,
      )
    },
  )
})

describe('accountKey', () => {
  it.each([
    ['C:Galicia:ARS', 'galicia'],
    ['C:MercadoPago:ARS', 'mercadoPago'],
    ['C:BancoNacion:ARS', 'bancoNacion'],
    ['C:Unreconciled:USD', 'carlosUnreconciled'],
    ['P:BancoNacion:ARS', 'shared'],
    ['D:Unreconciled:ARS', 'danielaUnreconciled'],
    ['D:BancoNacion:USD:Daniela', 'danielaBancoNacion'],
    ['D:Other:ARS', undefined],
    ['X:Unknown:ARS', undefined],
  ])('maps %s to %s', (code, key) => {
    expect(accountKey(code)).toBe(key)
  })
})

describe('how an account looks when choosing it', () => {
  it.each([
    ['P:BancoNacion:ARS', { bank: 'common', people: ['C', 'D'] }],
    ['C:Galicia:ARS', { bank: 'galicia', people: ['C'] }],
    ['C:MercadoPago:ARS', { bank: 'mercadoPago', people: ['C'] }],
    ['D:Unreconciled:ARS', { bank: 'galicia', people: ['D'] }],
    ['D:Unreconciled:USD', { people: ['D'] }],
    ['C:BancoNacion:USD', { people: ['C'] }],
  ])('%s', (code, brand) => {
    expect(accountBrand(code)).toEqual(brand)
  })

  it('lists the common account first and keeps the rest in order', () => {
    const codes = ['C:Galicia:ARS', 'C:MercadoPago:ARS', 'P:BancoNacion:ARS']
    expect(commonFirst(codes.map((code) => ({ code }))).map(({ code }) => code)).toEqual([
      'P:BancoNacion:ARS',
      'C:Galicia:ARS',
      'C:MercadoPago:ARS',
    ])
  })
})
