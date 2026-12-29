import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

describe('backup workflow', () => {
  // The repo is public, and a remote export prints a link that downloads the whole database.
  it('drops the output of the production export', () => {
    const workflow = readFileSync(
      new URL('../.github/workflows/backup.yml', import.meta.url),
      'utf8',
    )
    const exports = workflow.split('\n').filter((line) => line.includes('backup:export'))

    expect(exports.map((line) => line.trim())).toEqual(['run: npm run backup:export > /dev/null'])
  })

  it('also runs on the tag that `./backup` pushes', () => {
    const workflow = readFileSync(
      new URL('../.github/workflows/backup.yml', import.meta.url),
      'utf8',
    )

    expect(workflow).toContain("tags: ['backup-*']")
  })

  // A failed drill must not leave the night without a copy.
  it('stores the copy, then runs the restore drill, then removes the plain dump', () => {
    const workflow = readFileSync(
      new URL('../.github/workflows/backup.yml', import.meta.url),
      'utf8',
    )
    const positions = ['git push', 'npm run backup:drill', 'rm -f backups/finance-wolf.sql'].map(
      (command) => workflow.indexOf(command),
    )

    expect(positions).not.toContain(-1)
    expect(positions).toEqual([...positions].sort((a, b) => a - b))
  })
})
