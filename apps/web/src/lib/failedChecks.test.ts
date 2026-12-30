import type { LastBankCheck } from '@finance-wolf/shared'
import { describe, expect, it } from 'vitest'
import { failedChecks } from './failedChecks'

const check = (part: LastBankCheck['part'], bankMinor: number, date = '2026-12-29') => ({
  id: '00000000-0000-4000-8000-000000000801',
  accountId: '00000000-0000-4000-8000-000000000802',
  date,
  bankMinor,
  appMinor: 5,
  matchedOn: null,
  part,
})

describe('failedChecks', () => {
  it('gives the day of each part that did not match', () => {
    expect(failedChecks([check('P', 4), check('C', 5), check('D', 6, '2026-12-28')])).toEqual({
      P: '2026-12-29',
      D: '2026-12-28',
    })
  })

  it('leaves out the accounts outside the common money, and checks that could not be read', () => {
    expect(failedChecks([check(null, 4)])).toEqual({})
    expect(failedChecks(null)).toEqual({})
  })
})
