import type { DOMWrapper } from '@vue/test-utils'

/** For tests: the full name of a choice, which an account shows shortened next to its logo. */
export const tileName = (tile: Omit<DOMWrapper<Element>, 'exists'>) =>
  tile.get('input').attributes('aria-label') ?? tile.get('.name').text()
