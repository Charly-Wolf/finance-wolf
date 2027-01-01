import type { BeforeOpening, Currency, PresetTransactionRequest } from '@finance-wolf/shared'

export type QuickAddPreset =
  'mine' | 'hers' | 'shared' | 'pool-to-me' | 'pool-to-her' | 'shared-income'

/** The answer about a date on or before the opening; empty for any other date. */
export type OpeningAnswer = { beforeOpening?: BeforeOpening; openingId?: string }

export function openingAnswer({ beforeOpening, openingId }: OpeningAnswer): OpeningAnswer {
  return {
    ...(beforeOpening && { beforeOpening }),
    ...(openingId && { openingId }),
  }
}

type QuickAddBase = OpeningAnswer & {
  id: string
  date: string
  description: string
  amountMinor: number
  currency: Currency
}

export type QuickAddPresetInput =
  | (QuickAddBase & {
      preset: 'mine' | 'hers' | 'shared'
      fundingAccountId: string
      categoryAccountId: string
    })
  | (QuickAddBase & {
      preset: 'pool-to-me' | 'pool-to-her'
      poolAccountId: string
      recipientAccountId: string
    })
  | (QuickAddBase & {
      preset: 'shared-income'
      receivingAccountId: string
      incomeAccountId: string
    })

type WithoutId<T> = T extends unknown ? Omit<T, 'id'> : never
/** What the movement form reads: a preset input still without its ID. */
export type MovementValues = WithoutId<QuickAddPresetInput>

export function buildQuickAddPreset(input: QuickAddPresetInput): PresetTransactionRequest {
  if ('poolAccountId' in input) {
    return {
      id: input.id,
      date: input.date,
      description: input.description,
      ...openingAnswer(input),
      preset: input.preset,
      amountMinor: input.amountMinor,
      currency: input.currency,
      poolAccountId: input.poolAccountId,
      recipientAccountId: input.recipientAccountId,
    }
  }

  if ('receivingAccountId' in input) {
    return {
      id: input.id,
      date: input.date,
      description: input.description,
      ...openingAnswer(input),
      preset: input.preset,
      amountMinor: input.amountMinor,
      currency: input.currency,
      receivingAccountId: input.receivingAccountId,
      incomeAccountId: input.incomeAccountId,
    }
  }

  return {
    id: input.id,
    date: input.date,
    description: input.description,
    ...openingAnswer(input),
    preset: input.preset,
    amountMinor: input.amountMinor,
    currency: input.currency,
    fundingAccountId: input.fundingAccountId,
    categoryAccountId: input.categoryAccountId,
  }
}

/** `split`: dollars for Carlos with part of a withdrawal, and the rest in pesos for Daniela. */
export type UsdOwner = 'split' | 'half' | 'carlos' | 'daniela'

export type UsdPurchaseInput = OpeningAnswer & {
  id: string
  date: string
  description: string
  /** The pesos that bought the dollars. */
  arsMinor: number
  usdMinor: number
  poolArsAccountId: string
  /** Where the dollars go: one of the two, or half in each, as `owner` says. */
  carlosUsdAccountId: string
  danielaUsdAccountId: string
  fxArsAccountId: string
  fxUsdAccountId: string
  fxRate: string
} & (
    | { owner: Exclude<UsdOwner, 'split'> }
    | { owner: 'split'; withdrawnMinor: number; danielaArsAccountId: string }
  )

/** What the dollar form reads: a purchase still without its ID. */
export type UsdPurchaseValues = WithoutId<UsdPurchaseInput>

/** The only accounts the dollar form uses, by the field each one fills. */
export const usdPurchaseCodes = {
  poolArsAccountId: 'P:BancoNacion:ARS',
  carlosUsdAccountId: 'C:BancoNacion:USD:Carlos',
  danielaUsdAccountId: 'D:BancoNacion:USD:Daniela',
  danielaArsAccountId: 'D:Unreconciled:ARS',
  fxArsAccountId: 'FX:ARS',
  fxUsdAccountId: 'FX:USD',
} as const

/** The pool only buys dollars at its own bank. */
export const usdPurchaseSource = 'Banco Nación'

export function buildUsdPurchase(input: UsdPurchaseInput) {
  const common = {
    id: input.id,
    date: input.date,
    description: input.description,
    ...openingAnswer(input),
    arsMinor: input.arsMinor,
    usdMinor: input.usdMinor,
    poolArsAccountId: input.poolArsAccountId,
    fxArsAccountId: input.fxArsAccountId,
    fxUsdAccountId: input.fxUsdAccountId,
    fxRate: input.fxRate,
    fxSource: usdPurchaseSource,
  }
  const { carlosUsdAccountId, danielaUsdAccountId } = input
  if (input.owner === 'split') {
    return {
      ...common,
      preset: 'usd-carlos-rest-daniela' as const,
      withdrawnMinor: input.withdrawnMinor,
      danielaArsAccountId: input.danielaArsAccountId,
      carlosUsdAccountId,
    }
  }
  if (input.owner === 'half') {
    return { ...common, preset: 'usd-half' as const, carlosUsdAccountId, danielaUsdAccountId }
  }
  if (input.owner === 'carlos') {
    return { ...common, preset: 'usd-carlos' as const, carlosUsdAccountId }
  }
  return { ...common, preset: 'usd-daniela' as const, danielaUsdAccountId }
}

/** What either form reads: an entry still without its ID. */
export type EntryValues = MovementValues | UsdPurchaseValues

export function buildEntry(values: EntryValues, id: string): PresetTransactionRequest {
  return 'owner' in values
    ? buildUsdPurchase({ ...values, id })
    : buildQuickAddPreset({ ...values, id })
}
