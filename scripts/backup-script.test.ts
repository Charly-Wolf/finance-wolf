import { spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

const script = fileURLToPath(new URL('../backup', import.meta.url))
const folders: string[] = []

/** Runs a copy of `backup` with a `git` that only writes down what it was asked. */
function backup(args: string[], { lastMessage = 'feat: x', failFetch = false } = {}) {
  const folder = mkdtempSync(join(tmpdir(), 'backup-'))
  folders.push(folder)
  copyFileSync(script, join(folder, 'backup'))
  writeFileSync(
    join(folder, 'git'),
    `#!/usr/bin/env bash
if [[ $1 == log ]]; then echo '${lastMessage}'; exit; fi
echo "$*" >> '${join(folder, 'calls')}'
${failFetch ? '[[ $1 != fetch ]]' : ''}
`,
  )
  chmodSync(join(folder, 'git'), 0o755)
  writeFileSync(join(folder, 'calls'), '')

  const run = spawnSync('bash', [join(folder, 'backup'), ...args], {
    encoding: 'utf8',
    env: { ...process.env, PATH: `${folder}:${process.env.PATH}` },
  })
  const calls = readFileSync(join(folder, 'calls'), 'utf8').split('\n').filter(Boolean)
  return { status: run.status, calls, output: run.stdout + run.stderr }
}

afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true })
})

describe('backup script', () => {
  // The tag goes on what GitHub already has: nothing local is committed or pushed with it.
  it('pushes a backup tag on the newest main of GitHub', () => {
    expect(backup([])).toMatchObject({
      status: 0,
      calls: [
        'fetch -q origin main',
        expect.stringMatching(/^tag backup-\d{8}-\d{6} origin\/main$/),
        expect.stringMatching(/^push -q origin backup-\d{8}-\d{6}$/),
      ],
    })
  })

  it('numbers its steps and says where to follow it', () => {
    const { output } = backup([])

    for (const text of ['1/3 Read GitHub', '2/3 Tag', '3/3 Push']) expect(output).toContain(text)
    expect(output).toContain('✔ Backup requested, not finished yet')
    expect(output).not.toContain(String.fromCharCode(27))
  })

  it('stops when GitHub cannot be reached', () => {
    const run = backup([], { failFetch: true })

    expect(run.status).not.toBe(0)
    expect(run.calls).toEqual(['fetch -q origin main'])
    expect(run.output).toContain('✖ Stopped at: Read GitHub')
  })

  it('refuses a commit that GitHub would skip', () => {
    expect(backup([], { lastMessage: 'docs: note [skip ci]' })).toMatchObject({
      status: 1,
      calls: ['fetch -q origin main'],
    })
  })

  it.each([
    [['-h'], 0],
    [['--now'], 2],
  ])('does nothing with %s', (args, status) => {
    expect(backup(args)).toMatchObject({ status, calls: [] })
  })
})
