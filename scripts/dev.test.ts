import { spawn } from 'node:child_process'
import { once } from 'node:events'
import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { createServer } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { assertPortsFree, prepare, servers, startTogether, type Command } from './dev.ts'

describe('prepare', () => {
  let root: string
  const calls: Command[] = []
  const run = (command: Command) => {
    calls.push(command)
  }

  beforeEach(() => {
    root = mkdtempSync(join(tmpdir(), 'dev-'))
    calls.length = 0
  })

  afterEach(() => rmSync(root, { recursive: true, force: true }))

  it('needs a copy, and says how to get one', async () => {
    await expect(prepare(root, run, [])).rejects.toThrow('npm run db:copy-prod')
    expect(calls).toEqual([])
  })

  describe('with a copy', () => {
    beforeEach(() => {
      const folder = join(root, 'apps/api/.wrangler/prod-copy/v3/d1/miniflare-D1DatabaseObject')
      mkdirSync(folder, { recursive: true })
      writeFileSync(join(folder, 'abc.sqlite'), '')
    })

    it('applies the pending migrations to the copy, then builds the web app', async () => {
      await prepare(root, run, [])

      expect(calls.map(({ args }) => args.join(' '))).toEqual([
        'd1 migrations apply finance-wolf --local --persist-to .wrangler/prod-copy',
        'run build -w @finance-wolf/web',
      ])
    })

    it('names each step before doing it', async () => {
      const steps: string[] = []
      await prepare(root, run, [], (step) => steps.push(`${step.at}/${step.total} ${step.name}`))

      expect(steps).toEqual(['1/2 Migrating the local copy', '2/2 Building the web app'])
    })

    it('changes nothing when a port is busy', async () => {
      const other = createServer().listen(0, '127.0.0.1')
      await once(other, 'listening')
      const { port } = other.address() as { port: number }
      try {
        await expect(prepare(root, run, [port])).rejects.toThrow(`Port ${port} is busy`)
        expect(calls).toEqual([])
      } finally {
        other.close()
      }
    })
  })
})

describe('assertPortsFree', () => {
  it('accepts a port nobody listens on', async () => {
    const other = createServer().listen(0, '127.0.0.1')
    await once(other, 'listening')
    const { port } = other.address() as { port: number }
    other.close()
    await once(other, 'close')

    await expect(assertPortsFree([port])).resolves.toBeUndefined()
  })
})

describe('servers', () => {
  it('serves the copy, on fixed ports', () => {
    const [api, web] = servers('/repo')

    expect(api!.args.join(' ')).toBe('dev --local --port 8787 --persist-to .wrangler/prod-copy')
    expect(web!.args.join(' ')).toBe('--port 5173 --strictPort')
  })
})

describe('startTogether', () => {
  // Starts a child of its own, as wrangler does with workerd, and prints both process ids.
  const nested = `const c = require('node:child_process').spawn(process.execPath, ['-e', 'setInterval(() => {}, 1000)']);
console.log(process.pid + ' ' + c.pid); setInterval(() => {}, 1000)`
  const node = (script: string): Command => ({
    file: process.execPath,
    args: ['-e', script],
    cwd: tmpdir(),
  })
  const alive = (pid: number) => {
    try {
      process.kill(pid, 0)
      return true
    } catch {
      return false
    }
  }

  it('stops both, with what they started, when asked', async () => {
    const pids: number[] = []
    const both = startTogether([node(nested), node(nested)], (command) => {
      const child = spawn(command.file, command.args, {
        cwd: command.cwd,
        detached: true,
        stdio: ['ignore', 'pipe', 'inherit'],
      })
      child.stdout.on('data', (data: Buffer) =>
        pids.push(...String(data).split(/\s+/).filter(Boolean).map(Number)),
      )
      return child
    })
    await expect.poll(() => pids.length).toBe(4)

    both.stop()

    expect(await both.done).toBe(0)
    await expect.poll(() => pids.filter(alive)).toEqual([])
  })

  it('stops the other and fails when one ends by itself', async () => {
    const both = startTogether([node('setInterval(() => {}, 1000)'), node('process.exit(0)')])

    expect(await both.done).toBe(1)
  })

  it('fails when one cannot start', async () => {
    const both = startTogether([
      node('setInterval(() => {}, 1000)'),
      { file: '/does/not/exist', args: [], cwd: tmpdir() },
    ])

    expect(await both.done).toBe(1)
  })
})
