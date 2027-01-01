import { describe, expect, it } from 'vitest'
import { createReporter } from './mockup-report.ts'
import type { Changes } from './mockups.ts'

const nothing: Changes = {
  changed: [],
  added: [],
  removed: [],
  figures: { carlos: [], daniela: [], added: [] },
  marks: { carlos: {}, daniela: {} },
}

const some: Changes = {
  ...nothing,
  changed: ['movements.html', 'quick-add.html'],
  added: ['pulse.html'],
  removed: ['old.html'],
  figures: {
    carlos: ['movements.html', 'movements.html#empty'],
    daniela: ['movements.html'],
    added: ['quick-add.html#new'],
  },
}

function report(plain: boolean) {
  let output = ''
  let time = 0
  const reporter = createReporter({
    plain,
    write: (text) => (output += text),
    now: () => (time += 41_000),
  })
  return { reporter, output: () => output }
}

const escape = String.fromCharCode(27)

describe('mockup report in a terminal', () => {
  it('redraws a bar with the count and the screen being compared', () => {
    const { reporter, output } = report(false)
    reporter.progress({ done: 0, total: 4, figure: 'pulse.html' })
    reporter.progress({ done: 2, total: 4, figure: 'movements.html#empty' })

    expect(output()).toContain('Committed version copied')
    expect(output()).toContain('2/4')
    expect(output()).toContain('50%')
    expect(output()).toContain('movements.html#empty')
    expect(output()).toContain(`${escape}[2K`)
  })

  it('fills the bar and says how long it took', () => {
    const { reporter, output } = report(false)
    reporter.progress({ done: 0, total: 4, figure: 'pulse.html' })
    reporter.summary(some)

    expect(output()).toContain('Compared')
    expect(output()).toContain('4/4')
    expect(output()).toContain('41 s')
  })
})

describe('mockup report as plain text', () => {
  it('has no colours nor redraws, and names the figures of each view', () => {
    const { reporter, output } = report(true)
    reporter.progress({ done: 0, total: 2, figure: 'movements.html' })
    reporter.progress({ done: 1, total: 2, figure: 'movements.html#empty' })
    reporter.summary(some)
    reporter.gallery('/gallery/index.html', true)

    expect(output()).not.toContain(escape)
    expect(output()).not.toContain('\r')
    expect(output()).toBe(
      [
        '🎨 Mockups',
        '',
        '✔ Committed version copied',
        '  Comparing 2 figures',
        '✔ Compared 2 figures in 41 s',
        '',
        '✎ changed   movements.html   2 Carlos · 1 Daniela',
        '✎ changed   quick-add.html   1 new',
        '✚ added     pulse.html',
        '✖ removed   old.html',
        '',
        'figures (carlos): movements.html, movements.html#empty',
        'figures (daniela): movements.html',
        'figures (added): quick-add.html#new',
        '',
        '➜ Gallery opened',
        '',
      ].join('\n'),
    )
  })

  it('says that nothing looks different', () => {
    const { reporter, output } = report(true)
    reporter.summary(nothing)
    reporter.gallery('/gallery/index.html', false)

    expect(output()).toContain('✔ Nothing looks different from the last commit')
    expect(output()).toContain('➜ Open /gallery/index.html')
  })

  it('blames no figure once all are compared', () => {
    const { reporter, output } = report(true)
    reporter.progress({ done: 0, total: 1, figure: 'pulse.html' })
    reporter.progress({ done: 1, total: 1, figure: '' })
    reporter.failed(new Error('disk full'))

    expect(output()).toContain('✖ Stopped\n  disk full\n')
  })

  it('names the figure where it stopped', () => {
    const { reporter, output } = report(true)
    reporter.progress({ done: 33, total: 89, figure: 'quick-add.html#usd' })
    reporter.failed(new Error('page.goto: net::ERR_FILE_NOT_FOUND\nRun: npx playwright install'))

    expect(output()).toContain('✖ Stopped at quick-add.html#usd (34/89)')
    expect(output()).toContain(
      '  page.goto: net::ERR_FILE_NOT_FOUND\n  Run: npx playwright install\n',
    )
  })
})
