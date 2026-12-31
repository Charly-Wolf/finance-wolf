// `npm run mockups`: opens the mockup gallery, with the figures that look different from the last
// commit shown next to their committed version.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { dirname, join, relative } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium, type Browser } from '@playwright/test'

const folder = 'docs/mockups'
export type Git = (args: string[]) => Buffer
/** A picture of a screen, given as `/path/page.html` or `/path/page.html#state`. */
export type Capture = (path: string) => Promise<Buffer>
/** The `src` of gallery frames: those that differ in each view, and those without a committed one. */
export type Figures = { carlos: string[]; daniela: string[]; added: string[] }
export type Changes = { changed: string[]; added: string[]; removed: string[]; figures: Figures }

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

async function compareFigures(mockups: string, screens: string[], capture: Capture) {
  const read = (folder: string) => {
    const path = join(folder, 'index.html')
    return existsSync(path) ? figuresIn(readFileSync(path, 'utf8')) : []
  }
  const committed = join(mockups, '.current')
  const before = new Set(read(committed).map(({ src }) => src))
  const differs = async (src: string) => {
    const old = await capture(join(committed, src))
    return !old.equals(await capture(join(mockups, src)))
  }

  const figures: Figures = { carlos: [], daniela: [], added: [] }
  for (const { src, views } of read(mockups)) {
    if (!screens.includes(pageOf(src))) continue
    if (!before.has(src)) {
      figures.added.push(src)
      continue
    }
    const carlos = await differs(src)
    const daniela = views ? await differs(danielaSource(src)) : carlos
    if (carlos) figures.carlos.push(src)
    if (daniela) figures.daniela.push(src)
  }
  return figures
}

/** Copies the committed mockups to `docs/mockups/.current/` and lists what looks different. */
export async function prepareComparison(
  root: string,
  git: Git,
  capture: Capture,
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

  const onDisk = readdirSync(mockups).filter(isScreen).sort()
  const files = readdirSync(mockups, { recursive: true, withFileTypes: true })
    .filter((entry) => entry.isFile())
    .map((entry) => relative(mockups, join(entry.parentPath, entry.name)))
    .filter((name) => !name.startsWith('.current'))
  const untouched =
    files.length === committed.size &&
    files.every((name) => committed.get(name)?.equals(readFileSync(join(mockups, name))))
  const existing = onDisk.filter((name) => committed.has(name))
  const figures = untouched
    ? { carlos: [], daniela: [], added: [] }
    : await compareFigures(mockups, existing, capture)
  const marked = new Set(Object.values(figures).flat().map(pageOf))
  const changes: Changes = {
    changed: existing.filter((name) => marked.has(name)),
    added: onDisk.filter((name) => !committed.has(name)),
    removed: [...committed.keys()]
      .filter((name) => isScreen(name) && !onDisk.includes(name))
      .sort(),
    figures,
  }
  // The gallery shows the time: the copy stays on disk and gets old after a commit.
  writeFileSync(
    join(target, 'changes.js'),
    `window.mockupChanges = ${JSON.stringify(changes)}\nwindow.mockupComparedAt = ${JSON.stringify(new Date().toISOString())}\n`,
  )
  return changes
}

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
    return await page.screenshot({ fullPage: true, animations: 'disabled' })
  } finally {
    await page.close()
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const root = fileURLToPath(new URL('../', import.meta.url))
  let browser: Promise<Browser> | undefined
  const changes = await prepareComparison(
    root,
    (args) => execFileSync('git', args, { cwd: root }),
    async (path) => screenshot(await (browser ??= chromium.launch()), path),
  )
  await (await browser)?.close()
  for (const kind of ['changed', 'added', 'removed'] as const) {
    if (changes[kind].length > 0) console.log(`${kind}: ${changes[kind].join(', ')}`)
  }
  for (const [view, sources] of Object.entries(changes.figures)) {
    if (sources.length > 0) console.log(`figures (${view}): ${sources.join(', ')}`)
  }
  const gallery = join(root, folder, 'index.html')
  const opened = process.platform === 'darwin' && spawnSync('open', [gallery]).status === 0
  if (!opened) console.log(`Open ${gallery}`)
}
