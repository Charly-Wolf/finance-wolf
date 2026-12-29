import { env } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'

describe('income concept migration', () => {
  it('seeds each concept with one income account in ARS and one in USD', async () => {
    const { results } = await env.DB.prepare(
      `SELECT c.name, c.icon, ars.code AS ars, usd.code AS usd,
              ars.kind AS arsKind, usd.kind AS usdKind
       FROM income_concept c
       JOIN account ars ON ars.income_concept_id = c.id AND ars.currency = 'ARS'
       JOIN account usd ON usd.income_concept_id = c.id AND usd.currency = 'USD'
       ORDER BY c.name`,
    ).all()

    const row = (name: string, icon: string, code: string) => ({
      name,
      icon,
      ars: code,
      usd: `${code}:USD`,
      arsKind: 'income',
      usdKind: 'income',
    })
    expect(results).toEqual([
      row('Alquiler Ezeiza', 'house', 'P:Rent-Ezeiza2'),
      row('Intereses Banco Nación', 'landmark', 'P:BankInterest'),
      row('Pensión', 'wallet', 'P:Pension'),
    ])
  })

  it('leaves the apartment rent out', async () => {
    const row = await env.DB.prepare(
      "SELECT income_concept_id AS concept FROM account WHERE code = 'C:Rent-Apartment'",
    ).first()

    expect(row).toEqual({ concept: null })
  })

  it('refuses a concept on an account that is not an income', async () => {
    await expect(
      env.DB.prepare(
        `UPDATE account SET income_concept_id = (SELECT id FROM income_concept LIMIT 1)
         WHERE code = 'P:BancoNacion:ARS'`,
      ).run(),
    ).rejects.toThrow()
  })
})
