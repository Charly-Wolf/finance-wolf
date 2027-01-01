// The local app on the copy of the production data: the built app on :8787, hot reload on :5173.
import { execFileSync, spawn, type ChildProcess } from 'node:child_process'
import { connect } from 'node:net'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { DATABASE, localDatabase, TARGET } from './copy-prod.ts'
import { createTerminal, isPlain, messageOf, type OnStep } from './terminal.ts'

// apps/web/vite.config.ts sends /api to this port.
const API_PORT = 8787
const WEB_PORT = 5173

export interface Command {
  file: string
  args: string[]
  cwd: string
}

const bin = (root: string, name: string) => join(root, 'node_modules/.bin', name)

function answers(port: number, host: string): Promise<boolean> {
  return new Promise((resolve) => {
    const socket = connect({ port, host })
    const finish = (answer: boolean) => {
      socket.destroy()
      resolve(answer)
    }
    socket.once('connect', () => finish(true))
    socket.once('error', () => finish(false))
  })
}

export async function assertPortsFree(ports: number[]): Promise<void> {
  for (const port of ports) {
    // Vite may listen on IPv6 only, wrangler on IPv4 only.
    const busy = await Promise.all(['127.0.0.1', '::1'].map((host) => answers(port, host)))
    if (busy.includes(true)) {
      throw new Error(`Port ${port} is busy: stop what is running there first`)
    }
  }
}

/** Checks first, so that nothing changes when the app cannot start. */
export async function prepare(
  root: string,
  run: (command: Command) => void,
  ports = [API_PORT, WEB_PORT],
  onStep: OnStep = () => {},
): Promise<void> {
  const api = join(root, 'apps/api')
  if (localDatabase(join(api, TARGET)) === undefined) {
    throw new Error('There is no local copy yet. Run: npm run db:copy-prod')
  }
  await assertPortsFree(ports)
  onStep({ at: 1, total: 2, name: 'Migrating the local copy' })
  run({
    file: bin(root, 'wrangler'),
    args: ['d1', 'migrations', 'apply', DATABASE, '--local', '--persist-to', TARGET],
    cwd: api,
  })
  onStep({ at: 2, total: 2, name: 'Building the web app' })
  run({ file: 'npm', args: ['run', 'build', '-w', '@finance-wolf/web'], cwd: root })
}

export function servers(root: string): Command[] {
  return [
    {
      file: bin(root, 'wrangler'),
      // Workers AI would need a remote session, which Cloudflare Access refuses here: no transcription.
      args: ['dev', '--local', '--port', String(API_PORT), '--persist-to', TARGET],
      cwd: join(root, 'apps/api'),
    },
    {
      file: bin(root, 'vite'),
      args: ['--port', String(WEB_PORT), '--strictPort'],
      cwd: join(root, 'apps/web'),
    },
  ]
}

// No stdin: wrangler would take the keyboard, and with it Ctrl-C. Each server leads its own process
// group, so stopping the group also stops what the server started (workerd).
const start = ({ file, args, cwd }: Command): ChildProcess =>
  spawn(file, args, { cwd, detached: true, stdio: ['ignore', 'inherit', 'inherit'] })

/** Runs until one ends or `stop` is called, then stops the rest. `done` is the exit code. */
export function startTogether(
  commands: Command[],
  startOne = start,
): { stop: () => void; done: Promise<number> } {
  let asked = false
  const children = commands.map(startOne)
  const stopAll = () => {
    for (const { pid } of children) {
      if (pid === undefined) continue
      try {
        process.kill(-pid, 'SIGTERM')
      } catch {
        // The whole group has ended already.
      }
    }
  }
  const ended = children.map(
    (child) =>
      new Promise<void>((resolve) => {
        const finish = () => {
          stopAll()
          resolve()
        }
        child.once('exit', finish)
        child.once('error', finish)
      }),
  )
  return {
    stop: () => {
      asked = true
      stopAll()
    },
    done: Promise.all(ended).then(() => (asked ? 0 : 1)),
  }
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const root = fileURLToPath(new URL('..', import.meta.url))
  // No wrangler header in our output: it advertises another CLI on every run.
  process.env.WRANGLER_HIDE_BANNER = 'true'
  const ui = createTerminal({
    plain: isPlain(process.stdout),
    write: (text) => process.stdout.write(text),
  })
  ui.title('🛠  Local app (real data)')
  try {
    await prepare(
      root,
      ({ file, args, cwd }) => {
        execFileSync(file, args, { cwd, stdio: ['ignore', 'inherit', 'inherit'] })
      },
      undefined,
      ui.step,
    )
  } catch (error) {
    ui.fail('Stopped', messageOf(error))
    process.exit(1)
  }
  ui.line()
  ui.ok('Starting the servers (Ctrl-C stops both)')
  ui.table([
    ['Built app', `http://localhost:${API_PORT}`],
    ['Hot reload', `http://localhost:${WEB_PORT}`],
  ])
  ui.line()
  const { stop, done } = startTogether(servers(root))
  for (const signal of ['SIGINT', 'SIGTERM', 'SIGHUP'] as const) process.on(signal, stop)
  process.exitCode = await done
  if (process.exitCode) ui.fail('A server stopped by itself: the other one was stopped too')
}
