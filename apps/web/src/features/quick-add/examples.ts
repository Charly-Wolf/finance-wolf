import type { Person } from '@finance-wolf/shared'

export const exampleKeys = [
  'sharedExpense',
  'myExpense',
  'rent',
  'pension',
  'purchase',
  'transfer',
] as const

export type ExampleKey = (typeof exampleKeys)[number]

/** Daniela has no Mercado Pago: her own expense leaves her Galicia. */
export const exampleTextKey = (key: ExampleKey, viewer: Person) =>
  `message.examples.${key}.${key === 'myExpense' && viewer === 'D' ? 'hers' : 'text'}`
