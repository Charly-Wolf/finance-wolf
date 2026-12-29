import { expect, it } from 'vitest'
import { withHeadersRevision } from './precacheHeaders'

const page = { url: 'index.html', revision: 'a', size: 1 }
const icon = { url: 'favicon.ico', revision: 'b', size: 2 }
const revision = (entry: typeof page, headers: string) =>
  withHeadersRevision([entry], headers)[0]?.revision

it('renews the cached page when the headers or the page change, and only then', () => {
  expect(revision(page, 'one')).toBe(revision(page, 'one'))
  expect(revision(page, 'two')).not.toBe(revision(page, 'one'))
  expect(revision({ ...page, revision: 'c' }, 'one')).not.toBe(revision(page, 'one'))
})

it('leaves the other files alone', () => {
  expect(withHeadersRevision([icon], 'one')).toEqual([icon])
})
