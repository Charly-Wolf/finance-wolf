// The look of our own scripts: colours and icons in a terminal, plain text anywhere else.
import { styleText } from 'node:util'

export type Step = { at: number; total: number; name: string }
export type OnStep = (step: Step) => void
export type Style = Parameters<typeof styleText>[0]

/** No colours nor redraws: the output is not a terminal, or `NO_COLOR` is set. */
export const isPlain = (stream: { isTTY?: boolean }) =>
  !stream.isTTY || Boolean(process.env.NO_COLOR)

export function createTerminal({
  plain,
  write,
}: {
  plain: boolean
  write: (text: string) => unknown
}) {
  const paint = (style: Style, text: string) =>
    plain ? text : styleText(style, text, { validateStream: false })
  const line = (text = '') => {
    write(`${text}\n`)
  }
  const bar = (done: number, total: number, style: Style, width: number) => {
    const full = Math.round((done / total) * width)
    return paint(style, '█'.repeat(full)) + paint('dim', '░'.repeat(width - full))
  }

  return {
    paint,
    line,
    bar,
    title(text: string) {
      line(paint('bold', text))
      line()
    },
    /** One line per step, never redrawn: the programs it runs may write below it. */
    step({ at, total, name }: Step) {
      line(`${bar(at, total, 'cyan', 10)} ${at}/${total} ${name}`)
    },
    ok(text: string) {
      line(`${paint('green', '✔')} ${text}`)
    },
    next(text: string) {
      line(`${paint('green', '➜')} ${text}`)
    },
    table(rows: [string, string][]) {
      const width = Math.max(0, ...rows.map(([name]) => name.length))
      for (const [name, value] of rows) line(`  ${name.padEnd(width)}   ${value}`)
    },
    fail(text: string, detail?: string) {
      line(`${paint('red', '✖')} ${text}`)
      if (detail) line(detail.replace(/^/gm, '  '))
    },
  }
}

export const messageOf = (error: unknown) =>
  error instanceof Error ? error.message : String(error)
