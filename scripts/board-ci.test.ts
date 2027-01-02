import { describe, expect, it } from 'vitest'
import { createCiWatch, renderCi } from './board-ci.ts'
import type { CiReport, Run } from './ci.ts'

const run = (over: Partial<Run> = {}): Run => ({
  id: 1,
  name: 'CI',
  title: 'feat: filter the board (FW-148)',
  status: 'completed',
  conclusion: 'success',
  event: 'push',
  started: '2030-01-01T12:00:00Z',
  branch: 'main',
  sha: 'abcdef1234',
  url: 'https://github.com/me/app/actions/runs/1',
  seconds: 130,
  jobs: [],
  left: undefined,
  ...over,
})
const report = (...runs: Run[]): CiReport => ({ runs, age: 3, remaining: 48, note: undefined })
const running = run({ status: 'in_progress', conclusion: null, left: 220 })

describe('when GitHub is asked', () => {
  const watch = () => {
    const state = { now: 0, refs: 'a', asked: 0, answer: report(run()) }
    const get = createCiWatch({
      read: () => {
        state.asked++
        return Promise.resolve(state.answer)
      },
      refs: () => state.refs,
      now: () => state.now,
    })
    return { state, get }
  }

  it('asks the first time and on request, and otherwise keeps the answer', async () => {
    const { state, get } = watch()
    await get()
    state.now = 600_000
    expect((await get()).report?.age).toBe(603)
    expect(state.asked).toBe(1)
    await get(true)
    expect(state.asked).toBe(2)
  })

  it('tells the reader when the question was asked for', async () => {
    const told: (boolean | undefined)[] = []
    const get = createCiWatch({
      read: (asking) => {
        told.push(asking)
        return Promise.resolve(report(running))
      },
      refs: () => 'a',
    })
    await get()
    await Promise.all([get(), get(true)])
    expect(told).toEqual([false, false, true])
  })

  it('goes on asking while a run is in progress', async () => {
    const { state, get } = watch()
    state.answer = report(running)
    await get()
    await get()
    state.answer = report(run())
    await get()
    await get()
    expect(state.asked).toBe(3)
  })

  it('asks when the refs change, until the new run shows up', async () => {
    const { state, get } = watch()
    await get()
    state.refs = 'b'
    await get()
    await get()
    expect(state.asked).toBe(3)
    state.answer = report(run({ id: 2 }), run())
    await get()
    await get()
    expect(state.asked).toBe(4)
  })

  it('goes on asking until it has the run of the pushed code', async () => {
    const { state, get } = watch()
    state.answer = { ...report(run()), behind: true }
    await get()
    state.now = 600_000
    await get()
    state.answer = report(run())
    await get()
    await get()
    expect(state.asked).toBe(3)
  })

  it('gives up two minutes after the refs changed', async () => {
    const { state, get } = watch()
    await get()
    state.refs = 'b'
    await get()
    state.now = 120_000
    await get()
    expect(state.asked).toBe(2)
  })

  it('shares one question between two pages', async () => {
    const { state, get } = watch()
    await Promise.all([get(), get()])
    expect(state.asked).toBe(1)
  })

  it('says why it could not read, and tries again when asked', async () => {
    let fail = true
    const get = createCiWatch({
      read: () => (fail ? Promise.reject(new Error('sin git')) : Promise.resolve(report(run()))),
      refs: () => 'a',
    })
    expect(await get()).toEqual({ report: undefined, error: 'sin git' })
    fail = false
    expect((await get(true)).error).toBeUndefined()
  })
})

describe('renderCi', () => {
  const step = (name: string, status: string, conclusion: string | null) => ({
    name,
    status,
    conclusion,
    seconds: 10,
  })
  const jobs = [
    { ...step('checks', 'completed', 'success'), id: 1, steps: [], annotations: [] },
    {
      ...step('e2e', 'in_progress', null),
      steps: [step('install', 'completed', 'success'), step('<b>', 'in_progress', null)],
      annotations: ['a <script> failed'],
    },
  ]
  const html = renderCi({ report: report({ ...running, jobs }), error: undefined })

  it('shows the run with its time left, its link and the quota', () => {
    expect(html).toContain('faltan ~<time data-down="220">3:40</time>')
    expect(html).toContain('<time data-up="130">2:10</time>')
    expect(html).toContain('href="https://github.com/me/app/actions/runs/1"')
    expect(html).toContain('quedan 48 consultas')
    expect(html).toContain('data-refresh>Actualizar</button>')
  })

  it('says when a run ended, and not its branch nor its commit', () => {
    // Local time, so that the test does not depend on the time zone.
    const started = new Date(2030, 0, 2, 17, 2).toISOString()
    const done = renderCi({ report: report(run({ started })), error: undefined })
    expect(done).toContain('<span class="at">2 ene · 17:04</span>')
    expect(done).not.toContain('main')
    expect(done).not.toContain('abcdef1')
    expect(html).not.toContain('class="at"')
  })

  it('colours the total of a run by how it ended', () => {
    const drawn = (over: Partial<Run>) => renderCi({ report: report(run(over)), error: undefined })
    expect(drawn({})).toContain('<span class="dur" style="color:var(--accent)">2:10</span>')
    expect(drawn({ conclusion: 'failure' })).toContain(
      '<span class="dur" style="color:var(--red)">2:10</span>',
    )
    expect(html).toContain('<span class="dur now">')
  })

  it('names each run by its commit, with the card apart', () => {
    expect(html).toContain('<span class="chip">FW-148</span> feat: filter the board</div>')
    const marked = renderCi({ report: report(run({ title: '<i>' })), error: undefined })
    expect(marked).toContain('&lt;i&gt;</div>')
  })

  it('keeps each job closed until it is touched, unless it failed, with its progress', () => {
    expect(html).toMatch(/data-key="ci:1:checks:completed">/)
    expect(html).toMatch(/data-key="ci:1:e2e:in_progress">/)
    expect(html).toContain('<progress max="2" value="1"></progress>')
    const broken = { ...step('checks', 'completed', 'failure'), id: 1, steps: [], annotations: [] }
    expect(renderCi({ report: report(run({ jobs: [broken] })), error: undefined })).toMatch(
      /data-key="ci:1:checks:completed" open>/,
    )
  })

  it('draws the jobs that run side by side together, and then the deploy', () => {
    const job = (name: string, status: string) => ({
      ...step(name, status, status === 'completed' ? 'success' : null),
      id: 1,
      steps: [],
      annotations: [],
    })
    const all = [
      job('checks', 'completed'),
      job('e2e (desktop, chromium)', 'completed'),
      job('e2e (iphone, webkit)', 'in_progress'),
      job('deploy', 'queued'),
    ]
    const drawn = renderCi({ report: report(run({ jobs: all })), error: undefined })
    expect(drawn).toContain('e2e · 1/2')
    expect(drawn).toContain('</span> desktop ')
    expect(drawn.indexOf('class="join"')).toBeGreaterThan(drawn.indexOf('e2e · 1/2'))
    expect(drawn.indexOf('deploy')).toBeGreaterThan(drawn.indexOf('class="join"'))
  })

  it('warns about a slow step, also on its folded job', () => {
    expect(html).not.toContain('suele tardar')
    const slow = {
      ...step('e2e', 'in_progress', null),
      id: 1,
      steps: [{ ...step('test', 'in_progress', null), usual: 80 }],
      annotations: [],
    }
    const drawn = renderCi({ report: report({ ...running, jobs: [slow] }), error: undefined })
    expect(drawn).toMatch(/<summary>[^\n]*e2e[^\n]*⚠️[^\n]*<\/summary>/)
    expect(drawn).toContain('⚠️ suele tardar 1:20</span></li>')
  })

  it('folds the runs without jobs', () => {
    const two = renderCi({
      report: report({ ...running, jobs }, run({ id: 2 })),
      error: undefined,
    })
    expect(two).toMatch(/data-key="ci:older"><summary>Anteriores · 1<\/summary>/)
  })

  it('does not let text from GitHub become markup, nor link elsewhere', () => {
    expect(html).not.toContain('<script>')
    expect(html).toContain('a &lt;script&gt; failed')
    expect(html).toContain('&lt;b&gt;')
    const other = renderCi({
      report: report(run({ url: 'javascript:alert(1)' })),
      error: undefined,
    })
    expect(other).not.toContain('href=')
  })

  it('sums up the running run, or else the newest CI one, for the side', () => {
    expect(html).toMatch(/<template class="mini">.*CI.*faltan ~<time data-down="220">/)
    const done = renderCi({ report: report(run()), error: undefined })
    expect(done).toMatch(/<template class="mini">.*✔.*FW-148.*<\/template>/)
  })

  it('labels each run by its kind, and the label opens it', () => {
    const drawn = (over: Partial<Run>) => renderCi({ report: report(run(over)), error: undefined })
    const label = (kind: string, text: string) =>
      `<a class="wf ${kind}" href="https://github.com/me/app/actions/runs/1" target="_blank" rel="noreferrer">${text} ↗</a>`
    expect(drawn({})).toContain(label('ci', 'CI'))
    expect(drawn({ branch: 'deploy-20300101' })).toContain(label('deploy', 'DEPLOY'))
    expect(drawn({ event: 'workflow_dispatch' })).toContain(label('deploy', 'DEPLOY'))
    expect(drawn({ name: 'Backup', branch: 'backup-20300101' })).toContain(
      label('backup', 'BACKUP'),
    )
    expect(drawn({})).not.toContain('ver en GitHub')
    expect(drawn({})).not.toContain('/actions/workflows/')
    const side = /<template class="mini">(.*?)<\/template>/.exec(drawn({ branch: 'deploy-1' }))?.[1]
    expect(side).toContain('<span class="wf deploy">DEPLOY</span>')
  })

  it('offers to retry a failed run, and warns when that may deploy', () => {
    const drawn = (over: Partial<Run>) => renderCi({ report: report(run(over)), error: undefined })
    expect(drawn({})).not.toContain('Reintentar')
    const failed = drawn({ conclusion: 'failure' })
    expect(failed).toContain('Reintentar en GitHub</a>')
    expect(failed).not.toContain('deployar')
    for (const over of [{ branch: 'deploy-20300101' }, { event: 'workflow_dispatch' }]) {
      expect(drawn({ conclusion: 'failure', ...over })).toContain('puede volver a deployar')
    }
  })

  it('says what is wrong', () => {
    const noted = { ...report(), age: undefined, note: 'GitHub respondió 500' }
    expect(renderCi({ report: noted, error: undefined })).toContain('⚠️ GitHub respondió 500')
    expect(renderCi({ report: noted, error: undefined })).toContain('Sin datos')
    expect(renderCi({ report: undefined, error: 'sin git' })).toContain('⚠️ sin git')
  })
})
