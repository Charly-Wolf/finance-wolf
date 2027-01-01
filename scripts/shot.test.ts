import { describe, expect, it } from 'vitest'
import { parseShots } from './shot.ts'

describe('parseShots', () => {
  it('reads mockups, with or without a state', () => {
    expect(parseShots(['pulse.html', 'movements.html#no-results']).targets).toEqual([
      { name: 'pulse.html', mockup: 'pulse.html' },
      { name: 'movements.html#no-results', mockup: 'movements.html#no-results' },
    ])
  })

  it('reads the steps to a screen of the app', () => {
    expect(parseShots(['app:', 'app:screen-balances>screen-history']).targets).toEqual([
      { name: 'app:', steps: [] },
      {
        name: 'app:screen-balances>screen-history',
        steps: ['screen-balances', 'screen-history'],
      },
    ])
  })

  it('takes the width, a phone by default', () => {
    expect(parseShots(['app:']).width).toBe(412)
    expect(parseShots(['app:', '--width=1280']).width).toBe(1280)
  })

  it('refuses anything else, so it never opens an app with real data', () => {
    for (const wrong of [
      'http://localhost:8787',
      '../private/a.html',
      '--width=x',
      '/etc/a.html',
    ]) {
      expect(() => parseShots([wrong])).toThrow(/Usage/)
    }
    expect(() => parseShots([])).toThrow(/Usage/)
  })
})
