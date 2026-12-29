import type { BalancesResponse, Person } from '@finance-wolf/shared'

type People = BalancesResponse['people']

/** One person's pesos and dollars, plus euros only when there are any. */
export function personAmounts(people: People, person: Person) {
  const of = (currency: People[number]['currency']) =>
    people.find((row) => row.person === person && row.currency === currency)?.minor ?? 0
  return { ars: of('ARS'), usd: of('USD'), eur: of('EUR') }
}

/** The common money: both parts together, which the debt between them does not change. */
export function commonAmounts(people: People) {
  const carlos = personAmounts(people, 'C')
  const daniela = personAmounts(people, 'D')
  return {
    ars: carlos.ars + daniela.ars,
    usd: carlos.usd + daniela.usd,
    eur: carlos.eur + daniela.eur,
  }
}
