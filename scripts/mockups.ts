// `npm run mockups`: opens the mockup gallery, with the figures that look different from the last
// commit shown next to their committed version.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium, type Browser } from '@playwright/test'
import { createReporter } from './mockup-report.ts'

const folder = 'docs/mockups'
export type Git = (args: string[]) => Buffer
/** A visible element of a screen: where it is (a selector) and how it looks. */
export type Item = { path: string; key: string }
/** A screen, given as `/path/page.html` or `/path/page.html#state`: its picture and its elements. */
export type Capture = (path: string) => Promise<{ picture: Buffer; items: Item[] }>
/** The selectors to box in the committed screen and in the one on disk. */
export type Marks = { before: string[]; after: string[] }
/** The `src` of gallery frames: those that differ in each view, and those without a committed one. */
export type Figures = { carlos: string[]; daniela: string[]; added: string[] }
/** The figure about to be compared, after `done` of `total`; no figure once all are. */
export type Progress = { done: number; total: number; figure: string }
type ViewMarks = { carlos: Record<string, Marks>; daniela: Record<string, Marks> }
export type Changes = {
  changed: string[]
  added: string[]
  removed: string[]
  figures: Figures
  marks: ViewMarks
}

const isScreen = (name: string) => name.endsWith('.html') && name !== 'index.html'

const pageOf = (src: string) => src.split('#')[0] ?? ''

const figuresIn = (gallery: string) =>
  [...gallery.matchAll(/<figure([^>]*)>.*?<iframe src="([^"]+)"/gs)].map(
    ([, attributes = '', src = '']) => ({ src, views: attributes.includes('data-views') }),
  )

/** The same screen seen by Daniela, as `docs/mockups/gallery.js` asks for it. */
function danielaSource(src: string) {
  const [page = '', hash = ''] = src.split('#')
  return `${page}#${['daniela', hash.replace(/^daniela-?/, '')].filter(Boolean).join('-')}`
}

/**
 * The elements without a pair, keeping the order (longest common subsequence): what only moved
 * because something above it grew is not boxed.
 */
export function diffItems(before: Item[], after: Item[]): Marks {
  const common = before.map(() => new Array<number>(after.length).fill(0))
  const at = (i: number, j: number) => common[i]?.[j] ?? 0
  for (let i = before.length - 1; i >= 0; i -= 1) {
    for (let j = after.length - 1; j >= 0; j -= 1) {
      common[i]![j] =
        before[i]!.key === after[j]!.key
          ? at(i + 1, j + 1) + 1
          : Math.max(at(i + 1, j), at(i, j + 1))
    }
  }
  const marks: Marks = { before: [], after: [] }
  let i = 0
  let j = 0
  while (i < before.length || j < after.length) {
    const old = before[i]
    const next = after[j]
    if (old && next && old.key === next.key) {
      i += 1
      j += 1
    } else if (old && (!next || at(i + 1, j) >= at(i, j + 1))) {
      marks.before.push(old.path)
      i += 1
    } else {
      marks.after.push(next!.path)
      j += 1
    }
  }
  return marks
}

async function compareFigures(
  mockups: string,
  screens: string[],
  capture: Capture,
  onProgress: (progress: Progress) => void,
) {
  const read = (folder: string) => {
    const path = join(folder, 'index.html')
    return existsSync(path) ? figuresIn(readFileSync(path, 'utf8')) : []
  }
  const committed = join(mockups, '.current')
  const before = new Set(read(committed).map(({ src }) => src))
  /** The boxes of a figure that looks different, or nothing if it looks the same. */
  const compare = async (src: string) => {
    const old = await capture(join(committed, src))
    const next = await capture(join(mockups, src))
    return old.picture.equals(next.picture) ? undefined : diffItems(old.items, next.items)
  }

  const figures: Figures = { carlos: [], daniela: [], added: [] }
  const marks: ViewMarks = { carlos: {}, daniela: {} }
  const shown = read(mockups).filter(({ src }) => screens.includes(pageOf(src)))
  figures.added.push(...shown.filter(({ src }) => !before.has(src)).map(({ src }) => src))
  const compared = shown.filter(({ src }) => before.has(src))
  for (const [done, { src, views }] of compared.entries()) {
    onProgress({ done, total: compared.length, figure: src })
    const carlos = await compare(src)
    const daniela = views ? await compare(danielaSource(src)) : carlos
    for (const [view, found] of [
      ['carlos', carlos],
      ['daniela', daniela],
    ] as const) {
      if (!found) continue
      figures[view].push(src)
      if (found.before.length + found.after.length > 0) marks[view][src] = found
    }
  }
  if (compared.length > 0) {
    onProgress({ done: compared.length, total: compared.length, figure: '' })
  }
  return { figures, marks }
}

/** Copies the committed mockups to `docs/mockups/.current/` and lists what looks different. */
export async function prepareComparison(
  root: string,
  git: Git,
  capture: Capture,
  onProgress: (progress: Progress) => void = () => {},
): Promise<Changes> {
  const mockups = join(root, folder)
  const target = join(mockups, '.current')
  rmSync(target, { recursive: true, force: true })
  mkdirSync(target)

  const committed = new Map(
    git(['ls-tree', '-r', '-z', '--name-only', 'HEAD', `${folder}/`])
      .toString()
      .split('\0')
      .filter(Boolean)
      .map((path) => {
        const name = path.slice(folder.length + 1)
        return [name, git(['show', `HEAD:${path}`])] as const
      }),
  )
  for (const [name, content] of committed) {
    mkdirSync(dirname(join(target, name)), { recursive: true })
    writeFileSync(join(target, name), content)
  }

  // The committed screens draw the boxes too, also those committed before `marks.js`.
  const marker = join(mockups, 'marks.js')
  if (existsSync(marker)) {
    writeFileSync(join(target, 'marks.js'), readFileSync(marker))
    for (const [name, content] of committed) {
      const page = content.toString()
      if (!isScreen(name) || page.includes('src="marks.js"')) continue
      writeFileSync(
        join(target, name),
        page.replace('</body>', '<script src="marks.js"></script>\n</body>'),
      )
    }
  }

  const onDisk = readdirSync(mockups).filter(isScreen).sort()
  const files = readdirSync(mockups, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(mockups, join(entry.parentPath, entry.name)))
    .filter((name) => !name.startsWith('.current'))
  const untouched =
    files.length === committed.size &&
    files.every((name) => committed.get(name)?.equals(readFileSync(join(mockups, name))))
  const existing = onDisk.filter((name) => committed.has(name))
  const { figures, marks } = untouched
    ? { figures: { carlos: [], daniela: [], added: [] }, marks: { carlos: {}, daniela: {} } }
    : await compareFigures(mockups, existing, capture, onProgress)
  const marked = new Set(Object.values(figures).flat().map(pageOf))
  const changes: Changes = {
    changed: existing.filter((name) => marked.has(name)),
    added: onDisk.filter((name) => !committed.has(name)),
    removed: [...committed.keys()]
      .filter((name) => isScreen(name) && !onDisk.includes(name))
      .sort(),
    figures,
    marks,
  }
  // The gallery shows the time: the copy stays on disk and gets old after a commit.
  writeFileSync(
    join(target, 'changes.js'),
    `window.mockupChanges = ${JSON.stringify(changes)}\nwindow.mockupComparedAt = ${JSON.stringify(new Date().toISOString())}\n`,
  )
  return changes
}

// Lists the visible elements of the page with what makes each look as it does. Position and size
// are left out, so that moving is not a change. A string: the scripts are typed without the DOM.
const listItems = `(() => {
  const properties = [
    'display', 'flex-direction', 'color', 'background-color', 'background-image', 'border-top',
    'border-right', 'border-bottom', 'border-left', 'border-radius', 'box-shadow', 'font-family',
    'font-size', 'font-weight', 'font-style', 'text-decoration-line', 'text-transform', 'padding',
    'margin-top', 'margin-bottom', 'row-gap', 'column-gap', 'opacity', 'filter',
  ]
  const items = []
  const visit = (element, path) => {
    const style = getComputedStyle(element)
    if (style.display === 'none') return
    const svg = element.tagName.toLowerCase() === 'svg'
    const box = element.getBoundingClientRect()
    if (box.width > 0 && box.height > 0 && style.visibility !== 'hidden') {
      const text = [...element.childNodes]
        .filter((node) => node.nodeType === 3)
        .map((node) => node.textContent.trim())
        .join(' ')
      const drawing = svg
        ? [...element.querySelectorAll('use')]
            .map((use) => document.querySelector(use.getAttribute('href'))?.innerHTML)
            .join('') + element.innerHTML
        : ''
      const values = ['src', 'value', 'placeholder', 'type'].map((name) => element.getAttribute(name))
      const look = properties.map((name) => style.getPropertyValue(name))
      // Bars and dots have nothing but their size; some marks are drawn only by CSS.
      if (!svg && element.children.length === 0 && !text) look.push(style.width, style.height)
      for (const pseudo of ['::before', '::after']) {
        const drawn = getComputedStyle(element, pseudo)
        look.push(...['content', 'background-color', 'border-top', 'width', 'height'].map(
          (name) => (drawn.content === 'none' ? '' : drawn.getPropertyValue(name)),
        ))
      }
      items.push({ path, key: JSON.stringify([element.tagName, text, drawing, values, look]) })
    }
    if (svg) return
    ;[...element.children].forEach((child, at) =>
      visit(child, path + ' > :nth-child(' + (at + 1) + ')'),
    )
  }
  visit(document.body, 'body')
  return items
})()`

/**
 * Screenshots of whole screens: the phone grows until nothing is left below a scroll, so a change
 * down there is seen too.
 */
async function screenshot(browser: Browser, path: string) {
  const [file = '', state = ''] = path.split('#')
  const page = await browser.newPage({ viewport: { width: 412, height: 915 } })
  try {
    await page.goto(`${pathToFileURL(file).href}#${state}`)
    // A string: the scripts are typed without the DOM.
    await page.evaluate(`
      for (let turn = 0; turn < 5; turn += 1) {
        const hidden = [...document.querySelectorAll('.content, .sheet')]
          .map((element) => element.scrollHeight - element.clientHeight)
        const most = Math.max(0, ...hidden)
        const phone = document.querySelector('.phone')
        if (!phone || most <= 1) break
        phone.style.height = phone.offsetHeight + Math.ceil(most / 0.92) + 'px'
      }
    `)
    const picture = await page.screenshot({ fullPage: true, animations: 'disabled' })
    return { picture, items: await page.evaluate<Item[]>(listItems) }
  } finally {
    await page.close()
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const report = createReporter({
    plain: !process.stdout.isTTY || Boolean(process.env.NO_COLOR),
    write: (text) => process.stdout.write(text),
  })
  let browser: Promise<Browser> | undefined
  try {
    const changes = await prepareComparison(
      root,
      (args) => execFileSync('git', args, { cwd: root }),
      async (path) => screenshot(await (browser ??= chromium.launch()), path),
      report.progress,
    )
    report.summary(changes)
    const gallery = join(root, folder, 'index.html')
    const opened = process.platform === 'darwin' && spawnSync('open', [gallery]).status === 0
    report.gallery(gallery, opened)
  } catch (error) {
    report.failed(error)
    process.exitCode = 1
  } finally {
    // A browser that did not start is already reported.
    await (await browser?.catch(() => undefined))?.close()
  }
}
