import { spawnSync } from 'node:child_process'
import { chmodSync, copyFileSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { fileURLToPath } from 'node:url'
import { afterEach, describe, expect, it } from 'vitest'

const script = fileURLToPath(new URL('../ship', import.meta.url))
const folders: string[] = []

/** Runs a copy of `ship` with a `git` that only writes down what it was asked. */
function ship(
  args: string[],
  {
    changes = true,
    branch = 'main',
    lastMessage = 'feat: x',
    input = 'feat: something\n',
    failOn = '',
  } = {},
) {
  const folder = mkdtempSync(join(tmpdir(), 'ship-'))
  folders.push(folder)
  copyFileSync(script, join(folder, 'ship'))
  writeFileSync(
    join(folder, 'git'),
    `#!/usr/bin/env bash
case "$1" in
  branch) echo '${branch}' ;;
  status) ${changes ? "echo ' M file'" : ':'} ;;
  log) echo '${lastMessage}' ;;
  rev-parse) echo 'abc1234' ;;
  *) echo "$*" >> '${join(folder, 'calls')}'; [[ "$1" != '${failOn}' ]] ;;
esac
`,
  )
  for (const name of ['git', 'ship']) chmodSync(join(folder, name), 0o755)
  writeFileSync(join(folder, 'calls'), '')

  const run = spawnSync('bash', [join(folder, 'ship'), ...args], {
    encoding: 'utf8',
    input,
    env: { ...process.env, PATH: `${folder}:${process.env.PATH}` },
  })
  const calls = readFileSync(join(folder, 'calls'), 'utf8').split('\n').filter(Boolean)
  return { status: run.status, calls, output: run.stdout + run.stderr }
}

afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true })
})

const committed = ['add -A', 'commit -q -m feat: something']
const tag = expect.stringMatching(/^tag deploy-\d{8}-\d{6}$/)
const pushedTag = expect.stringMatching(/^push -q origin deploy-\d{8}-\d{6}$/)

describe('ship', () => {
  it('commits and pushes without deploying', () => {
    expect(ship([])).toMatchObject({ status: 0, calls: [...committed, 'push -q'] })
  })

  it('pushes a deploy tag after the branch with --deploy', () => {
    expect(ship(['--deploy']).calls).toEqual([...committed, 'push -q', tag, pushedTag])
  })

  it('deploys what is already there when nothing changed', () => {
    expect(ship(['--deploy'], { changes: false }).calls).toEqual(['push -q', tag, pushedTag])
  })

  it('does not tag a branch other than main', () => {
    expect(ship(['--deploy'], { branch: 'other' }).calls).toEqual([...committed, 'push -q'])
  })

  it('refuses a deploy that GitHub would skip', () => {
    const skipped = { changes: false, lastMessage: 'docs: note [skip ci]' }
    expect(ship(['--deploy'], skipped)).toMatchObject({ status: 1, calls: [] })
  })

  it('asks before using a message that is not a conventional commit', () => {
    const message = 'npm run db:copy-prod'
    for (const answer of ['', '\n', 'n\n']) {
      expect(ship(['--deploy'], { input: `${message}\n${answer}` })).toMatchObject({
        status: 1,
        calls: [],
      })
    }
    expect(ship([], { input: `${message}\ny\n` }).calls).toEqual([
      'add -A',
      `commit -q -m ${message}`,
      'push -q',
    ])
  })

  it('takes a scope and a breaking mark without asking', () => {
    expect(ship([], { input: 'fix(web)!: something\n' }).status).toBe(0)
  })

  it('refuses to deploy what it does not push', () => {
    expect(ship(['--deploy', '--no-push'])).toMatchObject({ status: 2, calls: [] })
  })

  it('numbers its steps and sums up what it did, without colours in a pipe', () => {
    const { output } = ship(['--deploy'])

    for (const text of ['1/3 Commit', '2/3 Push', '3/3 Deploy tag']) expect(output).toContain(text)
    expect(output).toContain('✔ committed abc1234 · pushed · deploy requested')
    expect(output).not.toContain(String.fromCharCode(27))
  })

  it('says at which step it stopped', () => {
    const run = ship([], { failOn: 'push' })

    expect(run.status).not.toBe(0)
    expect(run.output).toContain('✖ Stopped at: Push')
  })
})
