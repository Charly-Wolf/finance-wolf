import { describe, expect, it } from 'vitest'
import { accountKey } from './accounts'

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
