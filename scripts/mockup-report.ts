// What `npm run mockups` prints: a bar that redraws in a terminal, and plain lines anywhere else.
import { styleText } from 'node:util'
import type { Changes, Progress } from './mockups.ts'

type Options = {
  /** No colours nor redraws: the output is not a terminal, or `NO_COLOR` is set. */
  plain: boolean
  write: (text: string) => unknown
  now?: () => number
}

const barWidth = 24
const spinner = '⠋⠙⠹⠸⠼⠴⠦⠧⠇⠏'
// Back to the start of a line and erase it; the second also goes one line up first.
const clearLine = '\r\u001b[2K'
const clearBoth = `${clearLine}\u001b[1A${clearLine}`

const pageOf = (src: string) => src.split('#')[0] ?? ''

export function createReporter({ plain, write, now = Date.now }: Options) {
  let last: Progress | undefined
  let started = 0
  let titled = false

  const paint = (style: Parameters<typeof styleText>[0], text: string) =>
    plain ? text : styleText(style, text, { validateStream: false })
  const line = (text = '') => write(`${text}\n`)
  const title = () => {
    if (titled) return
    titled = true
    line(paint('bold', '🎨 Mockups'))
    line()
  }
  const bar = (done: number, total: number, style: 'cyan' | 'green') => {
    const full = Math.round((done / total) * barWidth)
    return paint(style, '█'.repeat(full)) + paint('dim', '░'.repeat(barWidth - full))
  }

  function screens(changes: Changes) {
    const count = (sources: string[], page: string) =>
      sources.filter((src) => pageOf(src) === page).length
    const rows = [
      ...changes.changed.map((name) => ['yellow', '✎ changed', name] as const),
      ...changes.added.map((name) => ['green', '✚ added', name] as const),
      ...changes.removed.map((name) => ['red', '✖ removed', name] as const),
    ]
    const width = Math.max(0, ...rows.map(([, , name]) => name.length))
    for (const [style, label, name] of rows) {
      const counts = (
        [
          ['Carlos', changes.figures.carlos],
          ['Daniela', changes.figures.daniela],
          ['new', changes.figures.added],
        ] as const
      )
        .map(([view, sources]) => [view, count(sources, name)] as const)
        .filter(([, found]) => found > 0)
        .map(([view, found]) => `${paint('bold', String(found))} ${view}`)
        .join(' · ')
      line(`${paint(style, label.padEnd(12))}${name.padEnd(width)}   ${counts}`.trimEnd())
    }
    return rows.length
  }

  return {
    /** Called before each figure is compared, and once after the last one. */
    progress(step: Progress) {
      const first = !last
      last = step
      if (first) {
        started = now()
        title()
        line(`${paint('green', '✔')} Committed version copied`)
        if (plain) line(`  Comparing ${step.total} figures`)
      }
      if (plain) return
      const percent = Math.floor((step.done / step.total) * 100)
      const frame = spinner[step.done % spinner.length] ?? ''
      write(
        `${first ? '' : clearBoth}${paint('cyan', frame)} Comparing  ` +
          `${bar(step.done, step.total, 'cyan')}  ${step.done}/${step.total}  ` +
          `${paint('bold', `${percent}%`)}\n  ${paint('dim', step.figure)}`,
      )
    },

    summary(changes: Changes) {
      title()
      if (last) {
        const { total } = last
        const time = `${Math.round((now() - started) / 1000)} s`
        if (plain) line(`✔ Compared ${total} figures in ${time}`)
        else {
          write(clearBoth)
          line(
            `${paint('green', '✔')} Compared   ${bar(total, total, 'green')}  ${total}/${total}  ${paint('dim', time)}`,
          )
        }
        line()
      }
      const { changed, added, removed, figures } = changes
      if (changed.length + added.length + removed.length === 0) {
        line(paint('green', '✔ Nothing looks different from the last commit'))
        return
      }
      screens(changes)
      line()
      // Whoever reads a log has no gallery in front: name the figures too.
      if (!plain) return
      const named = Object.entries(figures).filter(([, sources]) => sources.length > 0)
      for (const [view, sources] of named) line(`figures (${view}): ${sources.join(', ')}`)
      if (named.length > 0) line()
    },

    gallery(path: string, opened: boolean) {
      line(`${paint('green', '➜')} ${opened ? 'Gallery opened' : `Open ${path}`}`)
    },

    failed(error: unknown) {
      title()
      if (last && !plain) write('\n')
      const where = last?.figure
        ? ` at ${paint('bold', last.figure)} (${last.done + 1}/${last.total})`
        : ''
      line(`${paint('red', '✖ Stopped')}${where}`)
      const message = error instanceof Error ? error.message : String(error)
      // All of it: a missing browser says how to install it after the first line.
      line(message.replace(/^/gm, '  '))
    },
  }
}
