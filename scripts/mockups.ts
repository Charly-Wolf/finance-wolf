// `npm run mockups`: opens the mockup gallery, with the screens that differ from the last commit
// shown next to their committed version.
import { execFileSync, spawnSync } from 'node:child_process'
import { existsSync, mkdirSync, readFileSync, readdirSync, rmSync, writeFileSync } from 'node:fs'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

const folder = 'docs/mockups'
/** Files every screen loads: a change in one of them can change any screen. */
const sharedFiles = ['styles.css', 'icons.js', 'states.js']

export type Git = (args: string[]) => Buffer
export type Changes = { changed: string[]; added: string[]; removed: string[] }

const isScreen = (name: string) => name.endsWith('.html') && name !== 'index.html'

/** Copies the committed mockups to `docs/mockups/.current/` and lists the screens that differ. */
export function prepareComparison(root: string, git: Git): Changes {
  const mockups = join(root, folder)
  const target = join(mockups, '.current')
  rmSync(target, { recursive: true, force: true })
  mkdirSync(target)

  const committed = new Map(
    git(['ls-tree', '-z', '--name-only', 'HEAD', `${folder}/`])
      .toString()
      .split('\0')
      .filter(Boolean)
      .map((path) => {
        const name = path.slice(folder.length + 1)
        return [name, git(['show', `HEAD:${path}`])] as const
      }),
  )
  for (const [name, content] of committed) writeFileSync(join(target, name), content)

  const differs = (name: string) => {
    const before = committed.get(name)
    const path = join(mockups, name)
    return before !== undefined && existsSync(path) && !before.equals(readFileSync(path))
  }
  const onDisk = readdirSync(mockups).filter(isScreen).sort()
  const everyScreen = sharedFiles.some(differs)
  const changes: Changes = {
    changed: onDisk.filter((name) => committed.has(name) && (everyScreen || differs(name))),
    added: onDisk.filter((name) => !committed.has(name)),
    removed: [...committed.keys()]
      .filter((name) => isScreen(name) && !onDisk.includes(name))
      .sort(),
  }
  // The gallery shows the time: the copy stays on disk and gets old after a commit.
  writeFileSync(
    join(target, 'changes.js'),
    `window.mockupChanges = ${JSON.stringify(changes)}\nwindow.mockupComparedAt = ${JSON.stringify(new Date().toISOString())}\n`,
  )
  return changes
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const changes = prepareComparison(root, (args) => execFileSync('git', args, { cwd: root }))
  for (const [kind, names] of Object.entries(changes)) {
    if (names.length > 0) console.log(`${kind}: ${names.join(', ')}`)
  }
  const gallery = join(root, folder, 'index.html')
  const opened = process.platform === 'darwin' && spawnSync('open', [gallery]).status === 0
  if (!opened) console.log(`Open ${gallery}`)
}
