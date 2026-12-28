import { describe, expect, it } from 'vitest'
import { obligationIcon } from './obligationIcon'

describe('obligationIcon', () => {
  it('picks an icon from the label', () => {
    expect(obligationIcon('Luz · Coopersive')).toBe('zap')
    expect(obligationIcon('Sanitario')).toBe('drop')
    expect(obligationIcon('ARBA Inmobiliario')).toBe('landmark')
    expect(obligationIcon('ABL')).toBe('building')
    expect(obligationIcon('Monotributo')).toBe('briefcase')
  })
})
