import { existsSync, mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { prepareComparison } from './mockups.ts'

const folders: string[] = []

/** A folder with these mockups on disk, and a `git` that answers with these committed ones. */
function prepare(committed: Record<string, string>, onDisk: Record<string, string>) {
  const root = mkdtempSync(join(tmpdir(), 'mockups-'))
  folders.push(root)
  const write = (path: string, text: string) => {
    mkdirSync(dirname(join(root, path)), { recursive: true })
    writeFileSync(join(root, path), text)
  }
  for (const [name, text] of Object.entries(onDisk)) write(`docs/mockups/${name}`, text)
  write('docs/mockups/.current/left-over.html', 'from an earlier run')

  const git = (args: string[]) => {
    if (args[0] === 'ls-tree') {
      return Buffer.from(
        Object.keys(committed)
          .map((name) => `docs/mockups/${name}\0`)
          .join(''),
      )
    }
    const name = (args[1] ?? '').replace('HEAD:docs/mockups/', '')
    return Buffer.from(committed[name] ?? '')
  }

  const changes = prepareComparison(root, git)
  const current = (name: string) => {
    const path = join(root, 'docs/mockups/.current', name)
    return existsSync(path) ? readFileSync(path, 'utf8') : undefined
  }
  return { changes, current }
}

afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true })
})

const none = { changed: [], added: [], removed: [] }

describe('mockup comparison', () => {
  it('finds nothing when the mockups are as committed', () => {
    const same = { 'pulse.html': 'a', 'styles.css': 'b' }
    expect(prepare(same, same).changes).toEqual(none)
  })

  it('tells changed, new and removed screens apart', () => {
    const { changes } = prepare(
      { 'pulse.html': 'a', 'more.html': 'b', 'old.html': 'c' },
      { 'pulse.html': 'a2', 'more.html': 'b', 'new.html': 'd' },
    )

    expect(changes).toEqual({ changed: ['pulse.html'], added: ['new.html'], removed: ['old.html'] })
  })

  it.each(['styles.css', 'icons.js', 'states.js'])(
    'marks every screen when %s changes',
    (shared) => {
      const committed = { 'pulse.html': 'a', 'more.html': 'b', [shared]: 'c' }
      const { changes } = prepare(committed, { ...committed, [shared]: 'c2' })

      expect(changes.changed).toEqual(['more.html', 'pulse.html'])
    },
  )

  it('does not count the gallery as a screen', () => {
    const { changes } = prepare(
      { 'index.html': 'a', 'gallery.js': 'b' },
      { 'index.html': 'a2', 'gallery.js': 'b2' },
    )

    expect(changes).toEqual(none)
  })

  it('leaves the committed mockups and the list of changes for the gallery', () => {
    const { current } = prepare({ 'pulse.html': 'a' }, { 'pulse.html': 'a2' })

    expect(current('pulse.html')).toBe('a')
    expect(current('left-over.html')).toBeUndefined()
    expect(current('changes.js')).toMatch(
      /^window\.mockupChanges = \{"changed":\["pulse\.html"\],"added":\[\],"removed":\[\]\}\nwindow\.mockupComparedAt = "\d{4}-\d{2}-\d{2}T[\d:.]+Z"\n$/,
    )
  })
})
