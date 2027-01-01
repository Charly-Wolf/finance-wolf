import { chmodSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'
import { createBackup } from './board-backup.ts'

const folders: string[] = []

/** A folder whose `./backup` is this script: the real one is never run. */
function folderWith(body: string) {
  const folder = mkdtempSync(join(tmpdir(), 'board-backup-'))
  folders.push(folder)
  writeFileSync(join(folder, 'backup'), `#!/usr/bin/env bash\n${body}\n`)
  chmodSync(join(folder, 'backup'), 0o755)
  return folder
}

afterEach(() => {
  for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true })
})

describe('createBackup', () => {
  it('runs the script in its folder, without colours, and says what it printed', async () => {
    const folder = folderWith('echo "asked $NO_COLOR"; echo oops >&2; pwd > where')

    expect(await createBackup(folder)()).toEqual({ ok: true, output: 'asked 1\noops' })
    expect(readFileSync(join(folder, 'where'), 'utf8')).toContain('board-backup-')
  })

  it('says that it failed', async () => {
    const backup = createBackup(folderWith('echo "Stopped at: Push"; exit 1'))

    expect(await backup()).toEqual({ ok: false, output: 'Stopped at: Push' })
  })

  it('runs one at a time', async () => {
    const backup = createBackup(folderWith('sleep 0.2'))
    const first = backup()

    expect(backup()).toBeUndefined()
    await first
    expect(await backup()).toMatchObject({ ok: true })
  })

  // A child of the script (git, ssh) that hangs must not keep the board waiting.
  it('stops what takes too long, with everything it started', async () => {
    const backup = createBackup(folderWith('echo Push; sleep 30'), 200)

    const result = await backup()

    expect(result?.ok).toBe(false)
    expect(result?.output).toContain('Push')
    expect(result?.unknown).toBe(true)
  })

  // A helper that left the group keeps the pipes open and cannot be stopped from here.
  it.each([
    ['after the script ended', ''],
    ['with the script still running', 'sleep 30'],
  ])(
    'does not wait for a detached helper, %s',
    async (_, then) => {
      const helper = `require('node:child_process').spawn('sleep', ['5'], { detached: true, stdio: 'inherit' }).unref()`
      const backup = createBackup(folderWith(`node -e "${helper}"\necho done\n${then}`), 1000)

      expect(await backup()).toMatchObject({ ok: false, unknown: true })
      expect(backup()).toBeDefined()
    },
    4000,
  )
})
