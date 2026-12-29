import { describe, expect, it } from 'vitest'
import { todayInBuenosAires } from './dates'

describe('todayInBuenosAires', () => {
  it('is still the previous day when Europe has already changed date', () => {
    expect(todayInBuenosAires(new Date('2027-01-01T02:59:00Z'))).toBe('2026-12-31')
    expect(todayInBuenosAires(new Date('2027-01-01T03:00:00Z'))).toBe('2027-01-01')
  })
})
