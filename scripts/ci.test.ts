import { mkdtempSync, readFileSync, rmSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { afterEach, beforeEach, describe, expect, it } from 'vitest'
import { exitCodeOf, formatReport, readCi, repoOf } from './ci.ts'

const at = (seconds: number) => new Date(Date.UTC(2030, 0, 1, 12, 0, seconds)).toISOString()
const start = Date.parse(at(0))

const run = (id: number, status: string, conclusion: string | null, branch = 'main') => ({
  id,
  name: 'CI',
  status,
  conclusion,
  event: 'push',
  head_branch: branch,
  head_sha: `sha${id}`,
  run_attempt: 1,
  run_started_at: at(0),
  updated_at: at(100),
  html_url: `https://example.test/runs/${id}`,
})

const job = (id: number, name: string, conclusion: string | null, seconds: number) => ({
  id,
  name,
  status: conclusion ? 'completed' : 'in_progress',
  conclusion,
  started_at: at(0),
  completed_at: conclusion ? at(seconds) : null,
  steps: [
    {
      name: 'npm test',
      status: conclusion ? 'completed' : 'in_progress',
      conclusion,
      started_at: at(0),
      completed_at: conclusion ? at(seconds) : null,
    },
  ],
})

let dir: string
let asked: string[]
let remaining: number

beforeEach(() => {
  dir = mkdtempSync(join(tmpdir(), 'ci-'))
  asked = []
  remaining = 59
})
afterEach(() => rmSync(dir, { recursive: true, force: true }))

const github = (answers: Record<string, unknown>) => async (url: string | URL | Request) => {
  const path = String(url).replace('https://api.github.com/repos/me/app/', '')
  asked.push(path)
  remaining -= 1
  const headers = {
    'x-ratelimit-remaining': String(remaining),
    'x-ratelimit-reset': String(start / 1000 + 3600),
  }
  return path in answers
    ? new Response(JSON.stringify(answers[path]), { headers })
    : new Response('{}', { status: 404, headers })
}

const list = 'actions/runs?per_page=30'
const jobsOf = (id: number) => `actions/runs/${id}/attempts/1/jobs`

const read = (
  answers: Record<string, unknown>,
  seconds = 0,
  covers?: (sha: string) => boolean,
  asking?: boolean,
) =>
  readCi({
    covers,
    asking,
    repo: 'me/app',
    cacheFile: join(dir, 'ci.json'),
    fetch: github(answers),
    now: () => start + seconds * 1000,
  })

const running = {
  [list]: {
    workflow_runs: [run(3, 'in_progress', null), run(2, 'completed', 'success')],
  },
  [jobsOf(3)]: { jobs: [job(31, 'checks', null, 0)] },
  [jobsOf(2)]: { jobs: [job(21, 'checks', 'success', 90), job(22, 'e2e', 'success', 120)] },
}

const failed = {
  [list]: { workflow_runs: [run(4, 'completed', 'failure')] },
  [jobsOf(4)]: { jobs: [job(41, 'checks', 'failure', 30)] },
  'check-runs/41/annotations': [
    { annotation_level: 'failure', message: 'Process completed with exit code 1.' },
    { annotation_level: 'failure', message: 'expected 1 to be 2' },
    { annotation_level: 'warning', message: 'old action' },
  ],
}

describe('npm run ci', () => {
  it('reads the repository from either kind of remote', () => {
    expect(repoOf('git@github-alias:me/app.git\n')).toBe('me/app')
    expect(repoOf('https://github.com/me/app')).toBe('me/app')
  })

  it('estimates the time left from earlier successful runs, job by job', async () => {
    const report = await read(running, 50)

    // `e2e` has not started: its 120 s are more than the 40 s left of `checks`.
    expect(report.runs[0]?.left).toBe(120)
    expect(formatReport(report)).toContain('faltan ~2:00')
    expect(exitCodeOf(report)).toBe(2)
  })

  // The running run has one step, and the earlier successful one says it takes `usual` seconds.
  const stepAfter = async (usual: number, seconds: number, later = seconds) => {
    const answers = { ...running, [jobsOf(2)]: { jobs: [job(21, 'checks', 'success', usual)] } }
    await read(answers, seconds)
    return (await read(answers, later)).runs[0]?.jobs[0]?.steps[0]?.usual
  }

  it.each([
    ['more than twice its usual time', 80, 161, 80],
    ['just twice its usual time', 80, 160, undefined],
    ['at least 30 s over', 10, 40, 10],
    ['less than 30 s over', 10, 39, undefined],
  ])('flags a running step, or not: %s', async (_, usual, seconds, flagged) => {
    expect(await stepAfter(usual, seconds)).toBe(flagged)
  })

  it('does not flag a step for the time since GitHub was last asked', async () => {
    expect(await stepAfter(10, 5, 44)).toBeUndefined()
    expect(asked).toHaveLength(3)
  })

  it('flags no step that has no earlier successful time', async () => {
    const report = await read(
      { ...running, [list]: { workflow_runs: [run(3, 'in_progress', null)] } },
      900,
    )

    expect(report.runs[0]?.jobs[0]?.steps[0]?.usual).toBeUndefined()
  })

  it('says which step failed and why, without the generic annotation', async () => {
    const report = await read(failed)
    const text = formatReport(report)

    expect(text).toContain('npm test')
    expect(text).toContain('expected 1 to be 2')
    expect(text).not.toContain('exit code 1')
    expect(text).not.toContain('old action')
    expect(exitCodeOf(report)).toBe(1)
  })

  it('does not ask again for what is finished, nor for the list within 45 s', async () => {
    await read(failed, 200)
    asked = []
    await read(failed, 230)
    expect(asked).toEqual([])

    await read(failed, 260)
    expect(asked).toEqual([list])
  })

  it('asks less often when few requests are left', async () => {
    remaining = 11
    await read(running)
    asked = []

    await read(running, 120)

    expect(asked).toEqual([])
  })

  it('keeps the last 5 requests and shows what it has, with its age', async () => {
    remaining = 8
    await read(failed)
    asked = []

    const report = await read(failed, 900)

    expect(asked).toEqual([])
    expect(report.age).toBe(900)
    expect(report.note).toContain('Quedan 5')
    expect(formatReport(report)).toContain('hace 15:00')
  })

  it('asks when told to, however recent the answer or few the requests', async () => {
    remaining = 15
    // After the earlier run ended, so that its jobs are final.
    await read(running, 101)
    asked = []
    await read(running, 102, undefined, true)
    expect(asked).toEqual([list, jobsOf(3)])
  })

  it('keeps the last 5 requests even when told to ask, and says so', async () => {
    remaining = 6
    await read({ [list]: { workflow_runs: [] } })
    asked = []
    const report = await read(running, 1, undefined, true)
    expect(asked).toEqual([])
    expect(report.note).toMatch(/vuelven a las/)
  })

  it('does not call green what it could not refresh', async () => {
    const green = {
      [list]: { workflow_runs: [run(2, 'completed', 'success')] },
      [jobsOf(2)]: running[jobsOf(2)],
    }
    expect(exitCodeOf(await read(green))).toBe(0)

    const report = await read({}, 60)

    expect(report.runs).toHaveLength(1)
    expect(report.note).toContain('404')
    expect(exitCodeOf(report)).toBe(2)
  })

  it('judges CI by its newest run, whatever other workflows did later', async () => {
    const backups = [10, 11, 12, 13, 14].map((id) => ({
      ...run(id, 'completed', 'success'),
      name: 'Backup',
    }))
    const report = await read({
      ...failed,
      [list]: { workflow_runs: [...backups, run(4, 'completed', 'failure')] },
    })

    expect(formatReport(report)).toContain('expected 1 to be 2')
    expect(exitCodeOf(report)).toBe(1)
  })

  it('leaves pull requests out of the result and of what it prints', async () => {
    const report = await read({
      [list]: {
        workflow_runs: [
          { ...run(4, 'completed', 'failure'), event: 'pull_request' },
          run(2, 'completed', 'success'),
        ],
      },
      [jobsOf(2)]: running[jobsOf(2)],
    })

    expect(asked).not.toContain(jobsOf(4))
    expect(exitCodeOf(report)).toBe(0)
  })

  it('strips terminal escape codes from what GitHub says', async () => {
    const report = await read({
      ...failed,
      'check-runs/41/annotations': [{ annotation_level: 'failure', message: 'a\u001b[2Jb\nc' }],
    })

    expect(report.runs[0]?.jobs[0]?.annotations).toEqual(['a[2Jb\nc'])
  })

  it('forgets a failure that a later run of the same commit passed', async () => {
    const later = { ...run(5, 'completed', 'success'), head_sha: 'sha4', run_started_at: at(500) }
    const report = await read({
      ...failed,
      [list]: { workflow_runs: [later, run(4, 'completed', 'failure')] },
      [jobsOf(5)]: running[jobsOf(2)],
    })

    expect(exitCodeOf(report)).toBe(0)
  })

  it('does not call green a commit that has no run yet', async () => {
    const report = await read(
      { [list]: { workflow_runs: [run(2, 'completed', 'success')] } },
      0,
      () => false,
    )

    expect(exitCodeOf(report)).toBe(2)
  })

  it('asks again for jobs read before their run ended', async () => {
    const green = { [list]: { workflow_runs: [run(2, 'completed', 'success')] } }
    // Read 60 s after the start, and GitHub says the run ended at 100 s.
    await read({ ...green, [jobsOf(2)]: running[jobsOf(2)] }, 60)
    asked = []

    await read({ ...green, [jobsOf(2)]: running[jobsOf(2)] }, 200)

    expect(asked).toContain(jobsOf(2))
  })

  it('says what a job that hit its time limit left written', async () => {
    const report = await read({
      ...failed,
      [jobsOf(4)]: { jobs: [job(41, 'checks', 'cancelled', 600)] },
    })

    expect(formatReport(report)).toContain('expected 1 to be 2')
  })

  it('annotates the failed e2e test in CI', () => {
    const config = readFileSync(new URL('../playwright.config.ts', import.meta.url), 'utf8')

    expect(config).toContain("['github']")
  })
})
