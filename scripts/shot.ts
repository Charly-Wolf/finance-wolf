// `npm run shot -- <target>...`: one picture with every mockup or app screen asked for, side by side.
// The app is always the e2e one, with fictional data.
import { spawn } from 'node:child_process'
import { mkdtempSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { setTimeout as wait } from 'node:timers/promises'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { chromium, type Browser, type Page, type Request } from '@playwright/test'
import { e2eServer, e2eUrl } from './e2e-server.ts'
import { createTerminal, isPlain, messageOf } from './terminal.ts'

export type Target = { name: string; mockup: string } | { name: string; steps: string[] }

const usage = `Usage: npm run shot -- [--width=412] <target>...
  movements.html#no-results            a mockup of docs/mockups, with its state
  app:                                 the first screen of the e2e app
  app:screen-balances>screen-history   the same, after clicking those data-testid`

export function parseShots(args: string[]) {
  const targets: Target[] = []
  let width = 412
  for (const arg of args) {
    const size = /^--width=(\d+)$/.exec(arg)
    if (size) width = Number(size[1])
    else if (/^[\w-]+\.html(#[\w-]*)?$/.test(arg)) targets.push({ name: arg, mockup: arg })
    else if (/^app:([\w-]+(>[\w-]+)*)?$/.test(arg)) {
      targets.push({ name: arg, steps: arg.slice('app:'.length).split('>').filter(Boolean) })
    } else throw new Error(`Unknown target: ${arg}\n${usage}`)
  }
  if (targets.length === 0) throw new Error(usage)
  return { targets, width }
}

const answers = () =>
  fetch(`${e2eUrl}/api/health`).then(
    (response) => response.ok,
    () => false,
  )

/** Starts the e2e Worker, unless one is running, and returns how to stop it. */
async function startApp(root: string) {
  if (await answers()) return () => {}
  // Its own process group, to stop the Worker together with the shell that started it.
  const server = spawn('bash', ['-c', e2eServer], { cwd: root, detached: true, stdio: 'ignore' })
  const stop = () => {
    if (server.pid && server.exitCode === null && server.signalCode === null) {
      process.kill(-server.pid)
    }
  }
  // Interrupted halfway, it must not leave the Worker on the port of the e2e tests.
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) {
    process.once(signal, () => {
      stop()
      process.exit(1)
    })
  }
  for (let second = 0; second < 120 && server.exitCode === null; second += 1) {
    if (await answers()) return stop
    await wait(1000)
  }
  stop()
  throw new Error('The e2e app did not start: run one e2e spec to see why')
}

/** Resolves when no request has been open for 300 ms. `networkidle` only counts from the page load. */
function requestsSettled(page: Page) {
  const open = new Set<Request>()
  let last = Date.now()
  page.on('request', (request) => open.add(request))
  for (const event of ['requestfinished', 'requestfailed'] as const) {
    page.on(event as 'requestfinished', (request) => {
      open.delete(request)
      last = Date.now()
    })
  }
  return async () => {
    const start = Date.now()
    while (open.size > 0 || Date.now() - Math.max(last, start) < 300) {
      if (Date.now() - start > 10_000) throw new Error('The screen is still loading after 10 s')
      await wait(50)
    }
  }
}

async function capture(browser: Browser, root: string, target: Target, width: number) {
  const context = await browser.newContext({
    viewport: { width, height: 915 },
    reducedMotion: 'reduce',
    serviceWorkers: 'block',
  })
  context.setDefaultTimeout(10_000)
  try {
    const page = await context.newPage()
    if ('mockup' in target) {
      const [file = '', state = ''] = target.mockup.split('#')
      await page.goto(`${pathToFileURL(join(root, 'docs/mockups', file)).href}#${state}`)
    } else {
      const settled = requestsSettled(page)
      await page.goto(e2eUrl)
      for (const step of target.steps) await page.getByTestId(step).first().click()
      await settled()
    }
    return await page.screenshot({ animations: 'disabled' })
  } finally {
    await context.close()
  }
}

/** At most four in a row and 1560 px wide: a bigger picture is scaled down when it is read. */
async function composite(
  browser: Browser,
  shots: { name: string; picture: Buffer }[],
  width: number,
) {
  const columns = Math.min(shots.length, 4)
  const each = Math.min(width, Math.floor(1560 / columns) - 12)
  const page = await browser.newPage({ viewport: { width: columns * (each + 12), height: 100 } })
  const figures = shots.map(
    ({ name, picture }) =>
      `<figure style="margin:6px;width:${each}px"><figcaption>${name.replaceAll('>', '&gt;')}</figcaption>` +
      `<img style="width:100%" src="data:image/png;base64,${picture.toString('base64')}"></figure>`,
  )
  await page.setContent(
    `<body style="margin:0;display:flex;flex-wrap:wrap;font:14px sans-serif">${figures.join('')}`,
  )
  const path = join(mkdtempSync(join(tmpdir(), 'finance-wolf-shot-')), 'shot.png')
  await page.screenshot({ path, fullPage: true })
  return path
}

// Progress goes to stderr: stdout carries only the path of the picture.
const ui = createTerminal({
  plain: isPlain(process.stderr),
  write: (text) => process.stderr.write(text),
})

async function main() {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const { targets, width } = parseShots(process.argv.slice(2))
  ui.title('📸 Shot')
  const needsApp = targets.some((target) => 'steps' in target)
  if (needsApp) ui.line('Starting the e2e app (fictional data)…')
  const stop = needsApp ? await startApp(root) : () => {}
  try {
    const browser = await chromium.launch()
    try {
      const shots: { name: string; picture: Buffer }[] = []
      for (const [index, target] of targets.entries()) {
        ui.step({ at: index + 1, total: targets.length, name: target.name })
        shots.push({ name: target.name, picture: await capture(browser, root, target, width) })
      }
      const path = await composite(browser, shots, width)
      ui.ok('Picture ready')
      console.log(path)
    } finally {
      await browser.close()
    }
  } finally {
    stop()
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  await main().catch((error: unknown) => {
    ui.fail('Stopped', messageOf(error))
    process.exitCode = 1
  })
}
