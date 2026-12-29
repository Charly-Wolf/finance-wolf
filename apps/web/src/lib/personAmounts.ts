import type { BalancesResponse, Person } from '@finance-wolf/shared'

type People = BalancesResponse['people']

/** One person's pesos and dollars, plus euros only when there are any. */
export function personAmounts(people: People, person: Person) {
  const of = (currency: People[number]['currency']) =>
    people.find((row) => row.person === person && row.currency === currency)?.minor ?? 0
  return { ars: of('ARS'), usd: of('USD'), eur: of('EUR') }
}
