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
})
