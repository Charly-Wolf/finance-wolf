import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'
import { createTerminal } from './terminal.ts'

function terminal(plain: boolean) {
  let output = ''
  return { ui: createTerminal({ plain, write: (text) => (output += text) }), output: () => output }
}

const escape = String.fromCharCode(27)

describe('terminal', () => {
  it('writes plain lines for a log', () => {
    const { ui, output } = terminal(true)
    ui.title('📦 Copy')
    ui.step({ at: 1, total: 2, name: 'Exporting' })
    ui.ok('Ready')
    ui.table([
      ['account', '2 rows'],
      ['id', '10 rows'],
    ])
    ui.next('Run: npm run dev')
    ui.fail('Stopped', 'first\nsecond')

    expect(output()).toBe(
      '📦 Copy\n\n█████░░░░░ 1/2 Exporting\n✔ Ready\n  account   2 rows\n  id        10 rows\n' +
        '➜ Run: npm run dev\n✖ Stopped\n  first\n  second\n',
    )
  })

  it('adds colours in a terminal', () => {
    const { ui, output } = terminal(false)
    ui.ok('Ready')

    expect(output()).toContain(escape)
  })
})

// The bash of macOS reads the first byte of an icon as part of the name in `$green✔`.
it.each(['ship', 'backup'])('%s braces every variable that an icon follows', (name) => {
  const script = readFileSync(new URL(`../${name}`, import.meta.url), 'utf8')

  expect(script.match(/\$[A-Za-z_]\w*\P{ASCII}/gu)).toBeNull()
})
