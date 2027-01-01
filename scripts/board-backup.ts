// The "Backup ahora" button of `npm run board`: it runs `./backup`, the same script as in a terminal.
import { spawn } from 'node:child_process'
import { join } from 'node:path'

/** `unknown`: it was cut, so the request may or may not have reached GitHub. */
export type Backup = { ok: boolean; output: string; unknown?: boolean }

const signals = ['SIGINT', 'SIGTERM', 'SIGHUP'] as const

/** Undefined while one is already running. */
export function createBackup(root: string, timeout = 60_000) {
  let running = false

  const run = () =>
    new Promise<Backup>((done) => {
      // Its own group, so that a `git` or `ssh` that hangs is stopped with it.
      const child = spawn(join(root, 'backup'), {
        cwd: root,
        detached: true,
        stdio: ['ignore', 'pipe', 'pipe'],
        env: { ...process.env, NO_COLOR: '1', GIT_TERMINAL_PROMPT: '0' },
      })
      let output = ''
      for (const stream of [child.stdout, child.stderr]) {
        stream.setEncoding('utf8').on('data', (chunk: string) => (output += chunk))
      }
      const kill = () => {
        try {
          process.kill(-child.pid!, 'SIGKILL')
        } catch {
          // Nothing of the group is left.
        }
      }
      // Ctrl+C on the board does not reach another group by itself.
      const stop = (signal: NodeJS.Signals) => {
        kill()
        process.kill(process.pid, signal)
      }
      for (const signal of signals) process.once(signal, stop)
      const end = (result: Omit<Backup, 'output'>, note = '') => {
        clearTimeout(timer)
        for (const signal of signals) process.off(signal, stop)
        running = false
        done({ ...result, output: `${output}${note}`.trim() })
      }
      // It does not wait for `close`: a helper that left the group may hold the pipes for long.
      const timer = setTimeout(() => {
        kill()
        child.stdout.destroy()
        child.stderr.destroy()
        end({ ok: false, unknown: true }, 'Cortado por tardar demasiado.')
      }, timeout)
      child.on('error', (error) => end({ ok: false }, error.message))
      child.on('close', (code) => end({ ok: code === 0 }))
    })

  return (): Promise<Backup> | undefined => {
    if (running) return undefined
    running = true
    return run()
  }
}
