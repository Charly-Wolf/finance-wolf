import { describe, expect, it } from 'vitest'
import { editAmount } from './amountInput'

/** Types one key at a time at the end, as a phone keyboard does. */
function type(keys: string, start = ''): string {
  let text = start
  for (const key of keys) {
    const next = text + key
    text = editAmount(text, { text: next, caret: next.length, kind: 'type' }).text
  }
  return text
}

describe('editAmount', () => {
  it.each([
    ['1234567', '1.234.567'],
    ['1234567,5', '1.234.567,5'],
    ['1234.56', '1.234,56'],
    ['0,05', '0,05'],
  ])('writes %s as %s while typing', (keys, expected) => {
    expect(type(keys)).toBe(expected)
  })

  it('keeps the caret next to the digit typed in the middle', () => {
    // "1.234" with a 9 typed after the 1.
    expect(editAmount('1.234', { text: '19.234', caret: 2, kind: 'type' })).toEqual({
      text: '19.234',
      caret: 2,
    })
    expect(editAmount('123', { text: '9123', caret: 1, kind: 'type' })).toEqual({
      text: '9.123',
      caret: 1,
    })
  })

  it('puts a deleted dot back and moves past it', () => {
    expect(editAmount('1.234', { text: '1234', caret: 1, kind: 'delete-back' })).toEqual({
      text: '1.234',
      caret: 1,
    })
    expect(editAmount('1.234', { text: '1234', caret: 1, kind: 'delete-forward' })).toEqual({
      text: '1.234',
      caret: 2,
    })
  })

  it('regroups after deleting a digit', () => {
    expect(editAmount('12.345', { text: '12.34', caret: 5, kind: 'delete-back' }).text).toBe(
      '1.234',
    )
  })

  it.each([
    ['1.234,56', '1.234,56'],
    ['1234.56', '1.234,56'],
    ['53360', '53.360'],
    ['1,234.56', '1,234.56'],
    ['-1', '-1'],
  ])('reads pasted %s as %s', (pasted, expected) => {
    expect(editAmount('', { text: pasted, caret: pasted.length, kind: 'replace' }).text).toBe(
      expected,
    )
  })

  it('does not reinterpret the dots of a text it could not read', () => {
    expect(type('7', '12.34.5')).toBe('12.34.57')
  })

  it.each([
    // `360` of 53.360 replaced by a pasted 50.
    ['53.360', '53.50', [3, 6], '5.350'],
    ['1.000', '1.00000', [5, 5], '100.000'],
    // The whole field selected: what is pasted stands on its own.
    ['53.360', '53.50', [0, 6], '53,50'],
  ] as const)('pasting over %s to get %s gives %s', (previous, text, selection, expected) => {
    const caret = text.length
    expect(editAmount(previous, { text, caret, kind: 'replace', selection }).text).toBe(expected)
  })
})
