import type { Currency } from './money'

export type { Currency } from './money'

export type Person = 'C' | 'D'
export type AccountOwner = Person | 'P'
export type NonAssetAccountKind = 'income' | 'expense' | 'fx' | 'equity'

export type LedgerAccount =
  | {
      readonly id: string
      readonly currency: Currency
      readonly kind: 'asset'
      readonly owner: AccountOwner
    }
  | {
      readonly id: string
      readonly currency: Currency
      readonly kind: NonAssetAccountKind
    }

export interface LedgerPosting {
  readonly accountId: string
  readonly amountMinor: number
  readonly currency: Currency
}

export interface Allocation {
  readonly currency: Currency
  readonly person: Person
  readonly shareMinor: number
}

export interface LedgerTransaction {
  readonly postings: readonly LedgerPosting[]
  readonly allocations: readonly Allocation[]
}

export type IouDeltas = Record<Currency, number>

export type TransactionPresetInput =
  | {
      readonly preset: 'mine' | 'hers' | 'shared'
      readonly amountMinor: number
      readonly currency: Currency
      readonly fundingAccountId: string
      readonly categoryAccountId: string
    }
  | {
      readonly preset: 'pool-to-me' | 'pool-to-her'
      readonly amountMinor: number
      readonly currency: Currency
      readonly poolAccountId: string
      readonly recipientAccountId: string
    }
  | {
      /** Money received that belongs to both, wherever it lands. */
      readonly preset: 'shared-income'
      readonly amountMinor: number
      readonly currency: Currency
      readonly receivingAccountId: string
      readonly incomeAccountId: string
    }
  | {
      readonly preset: 'settlement'
      readonly amountMinor: number
      readonly currency: Currency
      readonly fromAccountId: string
      readonly toAccountId: string
    }
  | {
      readonly preset: 'usd-half'
      readonly arsMinor: number
      readonly usdMinor: number
      readonly poolArsAccountId: string
      readonly carlosUsdAccountId: string
      readonly danielaUsdAccountId: string
      readonly fxArsAccountId: string
      readonly fxUsdAccountId: string
    }
  | {
      readonly preset: 'usd-carlos'
      readonly arsMinor: number
      readonly usdMinor: number
      readonly poolArsAccountId: string
      readonly carlosUsdAccountId: string
      readonly fxArsAccountId: string
      readonly fxUsdAccountId: string
    }
  | {
      readonly preset: 'usd-daniela'
      readonly arsMinor: number
      readonly usdMinor: number
      readonly poolArsAccountId: string
      readonly danielaUsdAccountId: string
      readonly fxArsAccountId: string
      readonly fxUsdAccountId: string
    }
  | {
      /** Dollars for Carlos with part of the pesos withdrawn; the rest are Daniela's. */
      readonly preset: 'usd-carlos-rest-daniela'
      readonly withdrawnMinor: number
      /** The pesos used to buy the dollars. */
      readonly arsMinor: number
      readonly usdMinor: number
      readonly poolArsAccountId: string
      readonly danielaArsAccountId: string
      readonly carlosUsdAccountId: string
      readonly fxArsAccountId: string
      readonly fxUsdAccountId: string
    }

const currencies: Currency[] = ['ARS', 'USD', 'EUR']
const people: Person[] = ['C', 'D']

export function addSafe(total: number, amount: number, label: string): number {
  const result = total + amount
  if (!Number.isSafeInteger(result)) {
    throw new Error(`${label} exceeds the safe integer range`)
  }
  return result === 0 ? 0 : result
}

export function splitPoolAmount(amountMinor: number): {
  carlosMinor: number
  sisterMinor: number
} {
  if (!Number.isSafeInteger(amountMinor)) {
    throw new Error(`Pool amount must be a safe integer, got ${amountMinor}`)
  }

  const carlosMinor = Math.sign(amountMinor) * Math.ceil(Math.abs(amountMinor) / 2)
  return { carlosMinor, sisterMinor: amountMinor - carlosMinor }
}

const fxRateScale = 10_000n

/**
 * Pesos paid per dollar, from the two amounts that moved: a decimal string with up to four
 * decimals, or undefined when there is no positive rate to state.
 */
export function deriveFxRate(arsMinor: number, usdMinor: number): string | undefined {
  if (![arsMinor, usdMinor].every((minor) => Number.isSafeInteger(minor) && minor > 0)) {
    return undefined
  }
  const usd = BigInt(usdMinor)
  // Half-up rounding in integers.
  const scaled = (BigInt(arsMinor) * fxRateScale * 2n + usd) / (usd * 2n)
  if (scaled === 0n) return undefined

  const fraction = String(scaled % fxRateScale)
    .padStart(4, '0')
    .replace(/0+$/, '')
  return `${scaled / fxRateScale}${fraction ? `.${fraction}` : ''}`
}

/** Only pesos are 50/50: the pool holds no other currency. */
export function isCommonForeignAccount(account: {
  readonly kind: string
  readonly owner?: AccountOwner | null
  readonly currency: Currency
}): boolean {
  return account.kind === 'asset' && account.owner === 'P' && account.currency !== 'ARS'
}

/** Refused for new entries; a reversal of an old one is still allowed. */
export function usesCommonForeignMoney(
  transaction: LedgerTransaction,
  accounts: ReadonlyMap<string, LedgerAccount>,
): boolean {
  return transaction.postings.some(({ accountId }) => {
    const account = accounts.get(accountId)
    return account !== undefined && isCommonForeignAccount(account)
  })
}

export function validateTransaction(
  transaction: LedgerTransaction,
  accounts: ReadonlyMap<string, LedgerAccount>,
): void {
  if (transaction.postings.length === 0) {
    throw new Error('A transaction must contain at least one posting')
  }

  const postingTotals = new Map<Currency, number>()
  const nonAssetTotals = new Map<Currency, number>()

  for (const posting of transaction.postings) {
    if (!Number.isSafeInteger(posting.amountMinor)) {
      throw new Error(`Posting amount must be a safe integer for ${posting.currency}`)
    }

    const account = accounts.get(posting.accountId)
    if (!account) throw new Error(`Unknown account ${posting.accountId}`)
    if (account.currency !== posting.currency) {
      throw new Error(`Posting currency does not match account currency for ${posting.accountId}`)
    }

    postingTotals.set(
      posting.currency,
      addSafe(postingTotals.get(posting.currency) ?? 0, posting.amountMinor, 'Posting total'),
    )

    if (account.kind !== 'asset') {
      nonAssetTotals.set(
        posting.currency,
        addSafe(
          nonAssetTotals.get(posting.currency) ?? 0,
          posting.amountMinor,
          'Non-asset posting total',
        ),
      )
    }
  }

  for (const [currency, total] of postingTotals) {
    if (total !== 0) throw new Error(`Posting amounts must sum to zero for ${currency}`)
  }

  const allocationTotals = new Map<Currency, number>()
  const seenAllocations = new Set<string>()

  for (const allocation of transaction.allocations) {
    if (!Number.isSafeInteger(allocation.shareMinor)) {
      throw new Error(`Allocation share must be a safe integer for ${allocation.currency}`)
    }
    if (!nonAssetTotals.has(allocation.currency)) {
      throw new Error(`Allocation has no non-asset postings for ${allocation.currency}`)
    }

    const key = `${allocation.currency}:${allocation.person}`
    if (seenAllocations.has(key)) {
      throw new Error(`Duplicate allocation for ${allocation.person} in ${allocation.currency}`)
    }
    seenAllocations.add(key)
    allocationTotals.set(
      allocation.currency,
      addSafe(
        allocationTotals.get(allocation.currency) ?? 0,
        allocation.shareMinor,
        'Allocation total',
      ),
    )
  }

  for (const [currency, total] of nonAssetTotals) {
    for (const person of people) {
      if (!seenAllocations.has(`${currency}:${person}`)) {
        throw new Error(`Missing ${person} allocation for ${currency}`)
      }
    }
    if (allocationTotals.get(currency) !== total) {
      throw new Error(`Allocation shares must match non-asset postings for ${currency}`)
    }
  }
}

export function calculateIouDeltas(
  transaction: LedgerTransaction,
  accounts: ReadonlyMap<string, LedgerAccount>,
): IouDeltas {
  validateTransaction(transaction, accounts)

  const assetChanges: IouDeltas = { ARS: 0, USD: 0, EUR: 0 }
  const carlosShares: IouDeltas = { ARS: 0, USD: 0, EUR: 0 }

  for (const posting of transaction.postings) {
    const account = accounts.get(posting.accountId)
    if (!account) throw new Error(`Unknown account ${posting.accountId}`)
    if (account.kind !== 'asset') continue

    const change =
      account.owner === 'C'
        ? posting.amountMinor
        : account.owner === 'P'
          ? splitPoolAmount(posting.amountMinor).carlosMinor
          : 0
    assetChanges[posting.currency] = addSafe(
      assetChanges[posting.currency],
      change,
      'Carlos asset change',
    )
  }

  for (const allocation of transaction.allocations) {
    if (allocation.person === 'C') {
      carlosShares[allocation.currency] = addSafe(
        carlosShares[allocation.currency],
        allocation.shareMinor,
        'Carlos allocation',
      )
    }
  }

  const deltas: IouDeltas = { ARS: 0, USD: 0, EUR: 0 }
  for (const currency of currencies) {
    deltas[currency] = addSafe(-assetChanges[currency], -carlosShares[currency], 'IOU delta')
  }
  return deltas
}

export function reverseTransaction(transaction: LedgerTransaction): LedgerTransaction {
  return {
    postings: transaction.postings.map((posting) => ({
      ...posting,
      amountMinor: -posting.amountMinor,
    })),
    allocations: transaction.allocations.map((allocation) => ({
      ...allocation,
      shareMinor: -allocation.shareMinor,
    })),
  }
}

export interface OpeningInput {
  /** Real balance of each asset account at the end of the cutoff day. */
  readonly balances: readonly { readonly accountId: string; readonly amountMinor: number }[]
  /** What Daniela owes Carlos; negative when Carlos owes Daniela. */
  readonly iou: Partial<Record<Currency, number>>
  readonly equityAccountIds: Partial<Record<Currency, string>>
}

/**
 * Opening entry: each balance against the currency's opening equity, with shares chosen so that
 * the IOU becomes the declared one (`share_C = -delta_a_C - iou`).
 */
export function buildOpening(
  input: OpeningInput,
  accounts: ReadonlyMap<string, LedgerAccount>,
): LedgerTransaction {
  const seen = new Set<string>()
  const balances = input.balances.map(({ accountId, amountMinor }) => {
    const account = accounts.get(accountId)
    if (!account) throw new Error(`Unknown account ${accountId}`)
    if (account.kind !== 'asset') throw new Error(`${accountId} is not an asset account`)
    if (seen.has(accountId)) throw new Error(`Duplicate balance for ${accountId}`)
    seen.add(accountId)
    if (!Number.isSafeInteger(amountMinor)) {
      throw new Error(`Opening balance must be a safe integer for ${accountId}`)
    }
    if (amountMinor < 0) throw new Error(`Opening balance cannot be negative for ${accountId}`)
    return { account, amountMinor }
  })

  const postings: LedgerPosting[] = []
  const allocations: Allocation[] = []

  for (const currency of currencies) {
    const iou = input.iou[currency] ?? 0
    if (!Number.isSafeInteger(iou)) {
      throw new Error(`Opening IOU must be a safe integer for ${currency}`)
    }
    const held = balances.filter(
      (balance) => balance.account.currency === currency && balance.amountMinor !== 0,
    )
    if (held.length === 0 && iou === 0) continue

    let total = 0
    let carlosAssets = 0
    for (const { account, amountMinor } of held) {
      postings.push({ accountId: account.id, amountMinor, currency })
      total = addSafe(total, amountMinor, 'Opening total')
      const carlos =
        account.owner === 'C'
          ? amountMinor
          : account.owner === 'P'
            ? splitPoolAmount(amountMinor).carlosMinor
            : 0
      carlosAssets = addSafe(carlosAssets, carlos, 'Carlos opening assets')
    }

    const equityAccountId = input.equityAccountIds[currency]
    if (!equityAccountId) throw new Error(`Missing opening equity account for ${currency}`)
    // Posted even when zero, so a currency with only a debt can carry its shares.
    const equity = addSafe(0, -total, 'Opening equity')
    postings.push({ accountId: equityAccountId, amountMinor: equity, currency })

    const carlosShare = addSafe(-carlosAssets, -iou, 'Carlos opening share')
    const sisterShare = addSafe(equity, -carlosShare, 'Daniela opening share')
    allocations.push(...splitAllocations(currency, carlosShare, sisterShare))
  }

  const opening = { postings, allocations }
  validateTransaction(opening, accounts)
  return opening
}

function splitAllocations(currency: Currency, carlosMinor: number, sisterMinor: number) {
  return [
    { currency, person: 'C' as const, shareMinor: carlosMinor },
    { currency, person: 'D' as const, shareMinor: sisterMinor },
  ]
}

export function buildPreset(input: TransactionPresetInput): LedgerTransaction {
  switch (input.preset) {
    case 'mine':
    case 'hers':
    case 'shared': {
      const shares =
        input.preset === 'mine'
          ? splitAllocations(input.currency, input.amountMinor, 0)
          : input.preset === 'hers'
            ? splitAllocations(input.currency, 0, input.amountMinor)
            : (() => {
                const split = splitPoolAmount(input.amountMinor)
                return splitAllocations(input.currency, split.carlosMinor, split.sisterMinor)
              })()
      return {
        postings: [
          {
            accountId: input.categoryAccountId,
            amountMinor: input.amountMinor,
            currency: input.currency,
          },
          {
            accountId: input.fundingAccountId,
            amountMinor: -input.amountMinor,
            currency: input.currency,
          },
        ],
        allocations: shares,
      }
    }
    case 'shared-income': {
      const split = splitPoolAmount(-input.amountMinor)
      return {
        postings: [
          {
            accountId: input.receivingAccountId,
            amountMinor: input.amountMinor,
            currency: input.currency,
          },
          {
            accountId: input.incomeAccountId,
            amountMinor: -input.amountMinor,
            currency: input.currency,
          },
        ],
        allocations: splitAllocations(input.currency, split.carlosMinor, split.sisterMinor),
      }
    }
    case 'pool-to-me':
    case 'pool-to-her':
      return {
        postings: [
          {
            accountId: input.poolAccountId,
            amountMinor: -input.amountMinor,
            currency: input.currency,
          },
          {
            accountId: input.recipientAccountId,
            amountMinor: input.amountMinor,
            currency: input.currency,
          },
        ],
        allocations: [],
      }
    case 'settlement':
      return {
        postings: [
          {
            accountId: input.fromAccountId,
            amountMinor: -input.amountMinor,
            currency: input.currency,
          },
          {
            accountId: input.toAccountId,
            amountMinor: input.amountMinor,
            currency: input.currency,
          },
        ],
        allocations: [],
      }
    case 'usd-half': {
      const ars = splitPoolAmount(input.arsMinor)
      const usd = splitPoolAmount(input.usdMinor)
      return {
        postings: [
          { accountId: input.poolArsAccountId, amountMinor: -input.arsMinor, currency: 'ARS' },
          { accountId: input.fxArsAccountId, amountMinor: input.arsMinor, currency: 'ARS' },
          ...[
            { accountId: input.carlosUsdAccountId, amountMinor: usd.carlosMinor },
            { accountId: input.danielaUsdAccountId, amountMinor: usd.sisterMinor },
          ]
            // One centavo cannot be halved.
            .filter(({ amountMinor }) => amountMinor !== 0)
            .map((posting) => ({ ...posting, currency: 'USD' as const })),
          { accountId: input.fxUsdAccountId, amountMinor: -input.usdMinor, currency: 'USD' },
        ],
        allocations: [
          ...splitAllocations('ARS', ars.carlosMinor, ars.sisterMinor),
          ...splitAllocations('USD', -usd.carlosMinor, -usd.sisterMinor),
        ],
      }
    }
    case 'usd-carlos':
      return onePersonPurchase(input, input.carlosUsdAccountId, 'C')
    case 'usd-daniela':
      return onePersonPurchase(input, input.danielaUsdAccountId, 'D')
    case 'usd-carlos-rest-daniela':
      return {
        postings: [
          {
            accountId: input.poolArsAccountId,
            amountMinor: -input.withdrawnMinor,
            currency: 'ARS',
          },
          { accountId: input.fxArsAccountId, amountMinor: input.arsMinor, currency: 'ARS' },
          {
            accountId: input.danielaArsAccountId,
            amountMinor: input.withdrawnMinor - input.arsMinor,
            currency: 'ARS',
          },
          { accountId: input.carlosUsdAccountId, amountMinor: input.usdMinor, currency: 'USD' },
          { accountId: input.fxUsdAccountId, amountMinor: -input.usdMinor, currency: 'USD' },
        ],
        allocations: [
          ...splitAllocations('ARS', input.arsMinor, 0),
          ...splitAllocations('USD', -input.usdMinor, 0),
        ],
      }
  }
}

/** Dollars for one person with pool pesos: that person bears the pesos and gets the dollars. */
function onePersonPurchase(
  input: Extract<TransactionPresetInput, { preset: 'usd-carlos' | 'usd-daniela' }>,
  usdAccountId: string,
  person: Person,
): LedgerTransaction {
  const shares = (currency: Currency, amountMinor: number) =>
    person === 'C'
      ? splitAllocations(currency, amountMinor, 0)
      : splitAllocations(currency, 0, amountMinor)
  return {
    postings: [
      { accountId: input.poolArsAccountId, amountMinor: -input.arsMinor, currency: 'ARS' },
      { accountId: input.fxArsAccountId, amountMinor: input.arsMinor, currency: 'ARS' },
      { accountId: usdAccountId, amountMinor: input.usdMinor, currency: 'USD' },
      { accountId: input.fxUsdAccountId, amountMinor: -input.usdMinor, currency: 'USD' },
    ],
    allocations: [...shares('ARS', input.arsMinor), ...shares('USD', -input.usdMinor)],
  }
}

export type EditablePresetInput = Extract<
  TransactionPresetInput,
  { preset: 'mine' | 'hers' | 'shared' | 'pool-to-me' | 'pool-to-her' | 'shared-income' }
>

/**
 * Inverse of `buildPreset` for the presets that can be edited, or undefined for anything else.
 * A shared amount of one minor unit is stored like `mine`, and reads back as it.
 */
export function presetFromTransaction(
  transaction: LedgerTransaction & { readonly kind: string },
  accounts: ReadonlyMap<string, LedgerAccount>,
): EditablePresetInput | undefined {
  const { kind, postings, allocations } = transaction
  const into = postings.find((posting) => posting.amountMinor > 0)
  const outOf = postings.find((posting) => posting.amountMinor < 0)
  if (postings.length !== 2 || !into || !outOf) return undefined
  if (into.amountMinor !== -outOf.amountMinor || into.currency !== outOf.currency) return undefined

  const target = accounts.get(into.accountId)
  const source = accounts.get(outOf.accountId)
  if (!source || !target) return undefined
  const { amountMinor, currency } = into
  const shareOf = (person: Person) =>
    allocations.find(
      (allocation) => allocation.person === person && allocation.currency === currency,
    )?.shareMinor

  if (kind === 'income') {
    if (target.kind !== 'asset' || source.kind !== 'income' || allocations.length !== 2) {
      return undefined
    }
    const split = splitPoolAmount(-amountMinor)
    if (shareOf('C') !== split.carlosMinor || shareOf('D') !== split.sisterMinor) return undefined
    return {
      preset: 'shared-income',
      amountMinor,
      currency,
      receivingAccountId: target.id,
      incomeAccountId: source.id,
    }
  }
  if (source.kind !== 'asset') return undefined

  // A settlement from the pool has the same postings as a transfer, so the kind decides.
  if (kind === 'transfer') {
    if (allocations.length !== 0 || source.owner !== 'P') return undefined
    if (target.kind !== 'asset' || target.owner === 'P') return undefined
    return {
      preset: target.owner === 'C' ? 'pool-to-me' : 'pool-to-her',
      amountMinor,
      currency,
      poolAccountId: source.id,
      recipientAccountId: target.id,
    }
  }

  if (kind !== 'expense' || target.kind !== 'expense' || allocations.length !== 2) return undefined
  const carlos = shareOf('C')
  const sister = shareOf('D')
  const preset =
    carlos === amountMinor && sister === 0
      ? 'mine'
      : carlos === 0 && sister === amountMinor
        ? 'hers'
        : carlos === splitPoolAmount(amountMinor).carlosMinor &&
            sister === splitPoolAmount(amountMinor).sisterMinor
          ? 'shared'
          : undefined
  if (!preset) return undefined
  return {
    preset,
    amountMinor,
    currency,
    fundingAccountId: source.id,
    categoryAccountId: target.id,
  }
}

export type PurchasePresetInput = Extract<
  TransactionPresetInput,
  { preset: 'usd-half' | 'usd-carlos' | 'usd-daniela' | 'usd-carlos-rest-daniela' }
>

/** Identity of an entry's postings and shares, whatever their order. */
export function entryFingerprint({ postings, allocations }: LedgerTransaction): string {
  return JSON.stringify([
    postings.map((p) => `${p.accountId}|${p.currency}|${p.amountMinor}`).sort(),
    allocations.map((a) => `${a.currency}|${a.person}|${a.shareMinor}`).sort(),
  ])
}

/**
 * Inverse of `buildPreset` for dollar purchases, or undefined when no preset makes exactly this
 * entry. One cent in halves does not say where Daniela's dollars would go, so it is undefined too.
 */
export function purchaseFromTransaction(
  transaction: LedgerTransaction & { readonly kind: string },
  accounts: ReadonlyMap<string, LedgerAccount>,
): PurchasePresetInput | undefined {
  if (transaction.kind !== 'fx') return undefined
  const find = (currency: Currency, role: AccountOwner | 'fx', sign: 1 | -1) =>
    transaction.postings.find((posting) => {
      const account = accounts.get(posting.accountId)
      const found = account?.kind === 'asset' ? account.owner : account?.kind
      return posting.currency === currency && found === role && posting.amountMinor * sign > 0
    })
  const pool = find('ARS', 'P', -1)
  const fxArs = find('ARS', 'fx', 1)
  const fxUsd = find('USD', 'fx', -1)
  if (!pool || !fxArs || !fxUsd) return undefined

  const carlos = find('USD', 'C', 1)
  const daniela = find('USD', 'D', 1)
  const rest = find('ARS', 'D', 1)
  const common = {
    arsMinor: fxArs.amountMinor,
    usdMinor: -fxUsd.amountMinor,
    poolArsAccountId: pool.accountId,
    fxArsAccountId: fxArs.accountId,
    fxUsdAccountId: fxUsd.accountId,
  }
  let input: PurchasePresetInput
  if (carlos && daniela) {
    input = {
      ...common,
      preset: 'usd-half',
      carlosUsdAccountId: carlos.accountId,
      danielaUsdAccountId: daniela.accountId,
    }
  } else if (carlos && rest) {
    input = {
      ...common,
      preset: 'usd-carlos-rest-daniela',
      withdrawnMinor: -pool.amountMinor,
      danielaArsAccountId: rest.accountId,
      carlosUsdAccountId: carlos.accountId,
    }
  } else if (carlos) {
    input = { ...common, preset: 'usd-carlos', carlosUsdAccountId: carlos.accountId }
  } else if (daniela) {
    input = { ...common, preset: 'usd-daniela', danielaUsdAccountId: daniela.accountId }
  } else return undefined
  return entryFingerprint(buildPreset(input)) === entryFingerprint(transaction) ? input : undefined
}
