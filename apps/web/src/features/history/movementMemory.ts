import type { MovementFilter } from '@finance-wolf/shared'

/** What coming back to the list needs (A38). It lasts until the app is reloaded and holds no data. */
export const movementMemory = {
  filter: {} as MovementFilter,
  pages: 1,
  scrollTop: 0,
  /** Months closed by a tap on their title. */
  folded: [] as string[],
}

export function forgetMovements() {
  Object.assign(movementMemory, { filter: {}, pages: 1, scrollTop: 0, folded: [] })
}
