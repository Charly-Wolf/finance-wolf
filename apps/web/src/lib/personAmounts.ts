import type { BalancesResponse, Currency, Person } from '@finance-wolf/shared'

/** One person's balance in a currency, with what it is made of. */
export type PersonPart = BalancesResponse['people'][number]

/** One person's pesos and dollars, plus euros only when there are any. */
export function personParts(people: readonly PersonPart[], person: Person) {
  const of = (currency: Currency): PersonPart =>
    people.find((row) => row.person === person && row.currency === currency) ?? {
      person,
      currency,
      minor: 0,
      poolMinor: 0,
      ownMinor: 0,
    }
  const eur = of('EUR')
  return { ars: of('ARS'), foreign: eur.minor === 0 ? [of('USD')] : [of('USD'), eur] }
}

/** The pesos of the common account: both halves together. */
export function commonPesos(people: readonly PersonPart[]): number {
  return personParts(people, 'C').ars.poolMinor + personParts(people, 'D').ars.poolMinor
}

/** Who owes more than what they hold, per currency: the other one's balance is not all in the bank. */
export function debtsOverPart(
  people: readonly PersonPart[],
): Pick<PersonPart, 'person' | 'currency'>[] {
  return people
    .filter(({ minor, poolMinor, ownMinor }) => minor < 0 && minor < poolMinor + ownMinor)
    .map(({ person, currency }) => ({ person, currency }))
}
