import { existsSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const root = new URL('../', import.meta.url)
const read = (path: string) => readFileSync(new URL(path, root), 'utf8')
const scripts = (path: string) =>
  Object.keys((JSON.parse(read(path)) as { scripts: Record<string, string> }).scripts)

// Only the lines inside code blocks are commands.
const commands = (markdown: string) =>
  markdown
    .split(/^```.*$/m)
    .filter((_, index) => index % 2 === 1)
    .flatMap((block) => block.split('\n'))
    .filter((line) => line.trim() !== '')

describe('command sheet', () => {
  it('only names npm scripts that exist', () => {
    const missing = commands(read('README.md')).filter((line) => {
      const match = /npm run ([\w:-]+)(?: -w @finance-wolf\/(\w+))?/.exec(line)
      if (!match) return false
      const [, script = '', workspace] = match
      const manifest = workspace ? `apps/${workspace}/package.json` : 'package.json'
      return !scripts(manifest).includes(script)
    })

    expect(missing).toEqual([])
  })

  it('marks every command that touches production', () => {
    const lines = commands(read('README.md'))
    const unmarked = (pattern: RegExp, mark: string) =>
      lines.filter((line) => pattern.test(line) && !line.includes(mark))

    expect(lines.filter((line) => /npm run deploy\b/.test(line))).toHaveLength(1)
    expect(unmarked(/npm run deploy\b|db:migrate:remote|wrangler secret/, '🔴')).toEqual([])
    expect(unmarked(/backup:export|db:copy-prod/, '🟡')).toEqual([])
  })

  it('links to files that exist', () => {
    const links = [...read('README.md').matchAll(/\]\(([^)#]+)(?:#[^)]*)?\)/g)].map(
      (match) => match[1] ?? '',
    )

    expect(links).toEqual(expect.arrayContaining(['docs/backup.md', 'docs/deploy.md']))
    expect(links.filter((link) => !existsSync(new URL(link, root)))).toEqual([])
  })
})
