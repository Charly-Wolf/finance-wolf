import { groupAmount } from './money'

export type AmountEdit = {
  /** What the field holds after the browser applied the change. */
  text: string
  caret: number
  /** `replace` is a paste or a fill: the dots in it are not ours. */
  kind: 'type' | 'delete-back' | 'delete-forward' | 'replace'
  /** What was selected before the change, when the browser told. */
  selection?: readonly [start: number, end: number] | undefined
}

/** Digits with the thousands dots this module writes, or none yet. */
function isOurs(text: string): boolean {
  return groupAmount(text.replaceAll('.', '')) === text
}

/** The index in `text` right after its first `count` digits and commas. */
function positionAfter(text: string, count: number): number {
  let position = 0
  while (count > 0 && position < text.length) {
    if (text[position] !== '.') count -= 1
    position += 1
  }
  return position
}

/** The field's next text and caret, with the thousands dots in place. */
export function editAmount(previous: string, edit: AmountEdit): { text: string; caret: number } {
  const { text, caret, kind } = edit
  const asIs = { text, caret }

  // A paste that keeps part of the number: the dots around it are ours.
  const [start, end] = edit.selection ?? [0, previous.length]
  const partial = kind === 'replace' && (start > 0 || end < previous.length) && isOurs(previous)
  if (partial) {
    const after = previous.slice(end)
    const pasted = text.slice(start, text.length - after.length)
    if (!/^[\d,]*$/.test(pasted)) return asIs
    const head = previous.slice(0, start).replaceAll('.', '') + pasted
    const next = groupAmount(head + after.replaceAll('.', ''))
    return next === undefined ? asIs : { text: next, caret: positionAfter(next, head.length) }
  }

  if (kind === 'replace') {
    const trimmed = text.trim()
    // Grouped as written here, or plain with a comma or a dot for the cents.
    const plain = /^(0|[1-9]\d*)([.,]\d{0,2})?$/.test(trimmed)
    const next = plain ? groupAmount(trimmed.replace('.', ',')) : undefined
    return next === undefined ? asIs : { text: next, caret: next.length }
  }

  // Regrouping a text we did not write would change what its dots mean.
  if (!isOurs(previous)) return asIs

  // A phone keyboard may offer only the dot for the cents.
  const typed =
    kind === 'type' && text[caret - 1] === '.'
      ? `${text.slice(0, caret - 1)},${text.slice(caret)}`
      : text
  const next = groupAmount(typed.replaceAll('.', ''))
  if (next === undefined) return { text: typed, caret }

  // The caret stays after the same number of digits and commas.
  const position = positionAfter(next, typed.slice(0, caret).replaceAll('.', '').length)
  // Deleting forward a dot would otherwise put the caret before it again.
  const restoredDot = kind === 'delete-forward' && next === previous && next[position] === '.'
  return { text: next, caret: restoredDot ? position + 1 : position }
}
