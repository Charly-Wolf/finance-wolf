import { describe, expect, it } from 'vitest'
import { accountKey, accountMessage } from './accounts'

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
