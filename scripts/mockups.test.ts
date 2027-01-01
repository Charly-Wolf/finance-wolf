import {
  existsSync,
  mkdirSync,
  mkdtempSync,
  readFileSync,
  readdirSync,
  rmSync,
  writeFileSync,
} from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { diffItems, prepareComparison, type Item, type Progress } from './mockups.ts'

const folders: string[] = []

/** Stands for a screenshot: the page, its styles and, if the page names it, the state. */
function drawing(path: string) {
  const [file = '', state = ''] = path.split('#')
  const read = (name: string) => {
    const at = join(dirname(file), name)
    return existsSync(at) ? readFileSync(at, 'utf8') : ''
  }
  const page = readFileSync(file, 'utf8')
  const used = state && page.includes(`[${state}]`) ? state : ''
  const styles = page.includes('[styled]') ? read('styles.css') : ''
  return Promise.resolve(Buffer.from(`${page}|${styles}|${used}`))
}

/** A gallery with these figures; a `+` in front marks the ones drawn in both views. */
function index(...sources: string[]) {
  return sources
    .map((source) => {
      const views = source.startsWith('+') ? ' data-views' : ''
      return `<figure${views}><figcaption>x</figcaption><iframe src="${source.replace('+', '')}"></iframe></figure>`
    })
    .join('\n')
}

/** A folder with these mockups on disk, and a `git` that answers with these committed ones. */
async function prepare(
  committed: Record<string, string>,
  onDisk: Record<string, string>,
  capture = drawing,
  items: (path: string) => Item[] = () => [],
) {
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

  const captured: string[] = []
  const progress: Progress[] = []
  const changes = await prepareComparison(
    root,
    git,
    async (path) => {
      captured.push(path.slice(join(root, 'docs/mockups/').length))
      return { picture: await capture(path), items: items(path) }
    },
    (step) => progress.push(step),
  )
  const current = (name: string) => {
    const path = join(root, 'docs/mockups/.current', name)
    return existsSync(path) ? readFileSync(path, 'utf8') : undefined
  }
  return { changes, current, captured, progress }
}

afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true })
})

const none = {
  changed: [],
  added: [],
  removed: [],
  figures: { carlos: [], daniela: [], added: [] },
  marks: { carlos: {}, daniela: {} },
}

describe('mockup comparison', () => {
  it('finds nothing, without capturing, when the mockups are as committed', async () => {
    const same = { 'index.html': index('pulse.html'), 'pulse.html': 'a', 'styles.css': 'b' }
    const { changes, captured } = await prepare(same, same)

    expect(changes).toEqual(none)
    expect(captured).toEqual([])
  })

  it('tells changed, new and removed screens apart', async () => {
    const { changes } = await prepare(
      {
        'index.html': index('pulse.html', 'more.html', 'old.html'),
        'pulse.html': 'a',
        'more.html': 'b',
        'old.html': 'c',
      },
      {
        'index.html': index('pulse.html', 'more.html', 'new.html'),
        'pulse.html': 'a2',
        'more.html': 'b',
        'new.html': 'd',
      },
    )

    expect(changes).toEqual({
      changed: ['pulse.html'],
      added: ['new.html'],
      removed: ['old.html'],
      figures: { carlos: ['pulse.html'], daniela: ['pulse.html'], added: [] },
      marks: none.marks,
    })
  })

  it('marks only the figures of a page that look different', async () => {
    const gallery = index('pulse.html', 'pulse.html#open')
    const same = { 'index.html': gallery, 'pulse.html': 'a' }
    const { changes } = await prepare(same, { ...same, 'styles.css': 'new' }, (path) =>
      Promise.resolve(Buffer.from(path.endsWith('#open') ? path : 'same')),
    )

    expect(changes.figures).toEqual({
      carlos: ['pulse.html#open'],
      daniela: ['pulse.html#open'],
      added: [],
    })
  })

  it('compares both views of the figures that have them', async () => {
    const gallery = index('+pulse.html', '+pulse.html#open', 'pulse.html#none')
    const committed = { 'index.html': gallery, 'pulse.html': '[daniela-open] [none]' }
    const { changes } = await prepare(committed, {
      ...committed,
      'pulse.html': '[daniela-open] [none]',
      'styles.css': 'unused',
    })
    const hers = await prepare(
      { 'index.html': gallery, 'pulse.html': 'a' },
      { 'index.html': gallery, 'pulse.html': 'a' },
      (path) => Promise.resolve(Buffer.from(path.endsWith('#daniela-open') ? path : 'same')),
    )
    const changed = await prepare(
      { 'index.html': gallery, 'pulse.html': 'a' },
      { 'index.html': gallery, 'pulse.html': 'a', 'styles.css': 'new' },
      (path) => Promise.resolve(Buffer.from(path.endsWith('#daniela-open') ? path : 'same')),
    )

    expect(changes).toEqual(none)
    expect(hers.changes).toEqual(none)
    expect(changed.changes.figures).toEqual({ carlos: [], daniela: ['pulse.html#open'], added: [] })
    expect(changed.changes.changed).toEqual(['pulse.html'])
    expect(changed.captured).toContain('pulse.html#daniela')
    expect(changed.captured).not.toContain('pulse.html#daniela-none')
  })

  it('does not compare a state the last commit did not show', async () => {
    const { changes, captured } = await prepare(
      { 'index.html': index('pulse.html'), 'pulse.html': 'a' },
      { 'index.html': index('pulse.html', 'pulse.html#new'), 'pulse.html': 'a [new]' },
    )

    expect(changes.figures.added).toEqual(['pulse.html#new'])
    expect(captured).not.toContain('.current/pulse.html#new')
  })

  it.each(['styles.css', 'icons.js', 'states.js'])(
    'marks only the screens where %s shows',
    async (shared) => {
      const committed = {
        'index.html': index('pulse.html', 'more.html'),
        'pulse.html': 'a',
        'more.html': 'b',
        [shared]: 'c',
      }
      const { changes } = await prepare(committed, { ...committed, [shared]: 'c2' }, (path) =>
        Promise.resolve(
          Buffer.from(
            path.endsWith('pulse.html')
              ? readFileSync(join(dirname(path), shared), 'utf8')
              : 'same',
          ),
        ),
      )

      expect(changes.changed).toEqual(['pulse.html'])
    },
  )

  it('reports each figure before comparing it, with how many there are', async () => {
    const { progress } = await prepare(
      { 'index.html': index('pulse.html', 'pulse.html#open'), 'pulse.html': 'a' },
      {
        'index.html': index('pulse.html', 'pulse.html#open', 'pulse.html#new'),
        'pulse.html': 'a2',
      },
    )

    expect(progress).toEqual([
      { done: 0, total: 2, figure: 'pulse.html' },
      { done: 1, total: 2, figure: 'pulse.html#open' },
      { done: 2, total: 2, figure: '' },
    ])
  })

  it('copies the committed pictures of a subfolder', async () => {
    const same = { 'index.html': index('pulse.html'), 'pulse.html': 'a', 'logos/arba.png': 'png' }
    const { changes, current, captured } = await prepare(same, same)

    expect(current('logos/arba.png')).toBe('png')
    expect(changes).toEqual(none)
    expect(captured).toEqual([])
  })

  it('leaves the committed mockups and the list of changes for the gallery', async () => {
    const gallery = index('pulse.html')
    const { current } = await prepare(
      { 'index.html': gallery, 'pulse.html': 'a' },
      { 'index.html': gallery, 'pulse.html': 'a2' },
    )

    expect(current('pulse.html')).toBe('a')
    expect(current('left-over.html')).toBeUndefined()
    expect(current('changes.js')).toMatch(
      /^window\.mockupChanges = \{"changed":\["pulse\.html"\],"added":\[\],"removed":\[\],"figures":\{"carlos":\["pulse\.html"\],"daniela":\["pulse\.html"\],"added":\[\]\},"marks":\{"carlos":\{\},"daniela":\{\}\}\}\nwindow\.mockupComparedAt = "\d{4}-\d{2}-\d{2}T[\d:.]+Z"\n$/,
    )
  })

  it('gives the gallery the elements to box, in the figures that look different', async () => {
    const gallery = index('pulse.html', 'more.html')
    const committed = { 'index.html': gallery, 'pulse.html': 'a', 'more.html': 'b' }
    const { changes } = await prepare(
      committed,
      { ...committed, 'pulse.html': 'a2' },
      drawing,
      (path) => [{ path: 'p', key: path.includes('.current') ? 'old' : 'new' }],
    )

    const marks = { 'pulse.html': { before: ['p'], after: ['p'] } }
    expect(changes.marks).toEqual({ carlos: marks, daniela: marks })
  })

  it('lets the committed screens draw boxes, also those committed without the script', async () => {
    const page = '<body>a</body>'
    const { current } = await prepare(
      { 'index.html': index('pulse.html'), 'pulse.html': page },
      { 'index.html': index('pulse.html'), 'pulse.html': page, 'marks.js': 'marks' },
    )

    expect(current('pulse.html')).toBe('<body>a<script src="marks.js"></script>\n</body>')
    expect(current('marks.js')).toBe('marks')
  })
})

describe('mockup boxes', () => {
  const items = (...keys: string[]) => keys.map((key, at) => ({ path: `${key}@${at}`, key }))

  it('boxes what was changed on both sides', () => {
    expect(diffItems(items('title', 'red', 'end'), items('title', 'blue', 'end'))).toEqual({
      before: ['red@1'],
      after: ['blue@1'],
    })
  })

  it('boxes only the side that has what was added or removed, not what moved down', () => {
    expect(diffItems(items('a', 'b'), items('a', 'new', 'b'))).toEqual({
      before: [],
      after: ['new@1'],
    })
    expect(diffItems(items('a', 'gone', 'b'), items('a', 'b'))).toEqual({
      before: ['gone@1'],
      after: [],
    })
  })
})

it('every mockup screen can draw boxes', () => {
  const folder = new URL('../docs/mockups/', import.meta.url)
  const without = readdirSync(folder)
    .filter((name) => name.endsWith('.html') && name !== 'index.html')
    .filter((name) => !readFileSync(new URL(name, folder), 'utf8').includes('src="marks.js"'))

  expect(without).toEqual([])
})
