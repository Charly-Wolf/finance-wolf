// `npm run ci`: the GitHub Actions runs in text. It asks the anonymous API, which gives 60 requests an
// hour to this whole computer, so every answer is kept in a cache shared by whoever reads it.
import { execFileSync } from 'node:child_process'
import { mkdirSync, readFileSync, renameSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createTerminal, isPlain, messageOf, type Style } from './terminal.ts'

/** A list or an unfinished job is asked again after this long. */
const FRESH = 45_000
/** Requests left for anyone else. */
const RESERVE = 5
/** With fewer than this above the reserve, what is left is spread until the quota comes back. */
const LOW = 20
const HISTORY = 5
const SHOWN = 5
/** A running step is slow past twice its usual seconds, and at least this much over. */
const SLOW_BY = 30
const FAILED = ['failure', 'timed_out', 'startup_failure']

type Timed = {
  name: string
  status: string
  conclusion: string | null
  started_at: string | null
  completed_at: string | null
}
type ApiJob = Timed & { id: number; steps?: Timed[] }
type ApiRun = {
  id: number
  name: string
  /** The first line of the commit, on a push. */
  display_title?: string | undefined
  status: string
  conclusion: string | null
  event: string
  head_branch: string
  head_sha: string
  run_attempt: number
  run_started_at: string
  updated_at: string
  html_url: string
}
type Annotation = { annotation_level: string; message: string }

export type Part = {
  name: string
  status: string
  conclusion: string | null
  seconds: number | undefined
  /** The usual seconds of a running step, only when it takes far longer. */
  usual?: number
}
export type Job = Part & { steps: Part[]; annotations: string[] }
export type Run = Part & {
  id: number
  title: string
  event: string
  started: string
  branch: string
  sha: string
  url: string
  jobs: Job[]
  /** Estimated seconds to finish; only while it runs and there is history. */
  left: number | undefined
}
export type CiReport = {
  runs: Run[]
  /** Seconds since GitHub gave the list; undefined if it never did. */
  age: number | undefined
  remaining: number | undefined
  /** Why the data could not be refreshed. */
  note: string | undefined
  /** The run of the pushed code is not listed yet. */
  behind?: boolean
}

type Entry = { at: number; body: unknown }
type Cache = { remaining?: number; reset?: number; entries: Record<string, Entry> }

export const repoOf = (remote: string) => {
  const repo = /[:/]([^/:]+\/[^/]+?)(?:\.git)?\/?\s*$/.exec(remote)?.[1]
  if (!repo) throw new Error(`No reconozco el remoto: ${remote}`)
  return repo
}

/** Text from GitHub goes to a terminal: no control characters but the line break. */
const clean = (text: string) => text.replace(/(?!\n)\p{Cc}/gu, '')

/** Anyone can open a pull request on a public repository, and write what its run says. */
const isOurs = (run: { event: string }) => run.event !== 'pull_request'

const secondsBetween = (from: string | null, to: string | number | null) =>
  from && to !== null
    ? Math.max(0, Math.round((new Date(to).getTime() - Date.parse(from)) / 1000))
    : undefined

const partOf = (timed: Timed, now: number): Part => ({
  name: clean(timed.name),
  status: timed.status,
  conclusion: timed.conclusion,
  seconds: secondsBetween(
    timed.started_at,
    timed.status === 'completed' ? timed.completed_at : now,
  ),
})

const isRunning = ({ status }: { status: string }) => status !== 'completed'

/** Runs that do the same work, so that one tells how long another takes. */
const kindOf = (run: ApiRun) =>
  `${run.name} ${run.head_branch.startsWith('deploy-') ? 'deploy' : run.event}`

const median = (values: number[]) => {
  const sorted = [...values].sort((a, b) => a - b)
  const middle = Math.floor(sorted.length / 2)
  const high = sorted[middle] ?? 0
  return sorted.length % 2 ? high : Math.round(((sorted[middle - 1] ?? 0) + high) / 2)
}

/** Jobs run side by side, except `deploy`, which waits for the rest. */
function timeLeft(jobs: Job[], history: ApiJob[][]) {
  const past = new Map<string, number[]>()
  for (const job of history.flat()) {
    const seconds = secondsBetween(job.started_at, job.completed_at)
    if (job.conclusion === 'success' && seconds !== undefined)
      past.set(job.name, [...(past.get(job.name) ?? []), seconds])
  }
  if (!past.size) return undefined
  let checks = 0
  let deploy = 0
  for (const [name, values] of past) {
    const job = jobs.find((one) => one.name === name)
    if (job?.status === 'completed') continue
    const elapsed = job?.status === 'in_progress' ? (job.seconds ?? 0) : 0
    const left = Math.max(0, median(values) - elapsed)
    if (name === 'deploy') deploy = left
    else checks = Math.max(checks, left)
  }
  return checks + deploy
}

/**
 * Marks the running steps that may be hanging. Their time counts only up to `asked`, when GitHub said
 * they were running: since then they may have ended.
 */
function markSlow(jobs: Job[], raw: ApiJob[], history: ApiJob[][], asked: number) {
  for (const [index, job] of jobs.entries())
    for (const [position, step] of job.steps.entries()) {
      const started = raw[index]?.steps?.[position]?.started_at ?? null
      const elapsed = secondsBetween(started, asked)
      if (step.status !== 'in_progress' || elapsed === undefined) continue
      const past = history
        .flat()
        .filter((one) => one.name === job.name)
        .flatMap((one) => one.steps ?? [])
        .filter((one) => one.name === step.name && one.conclusion === 'success')
        .map((one) => secondsBetween(one.started_at, one.completed_at))
        .filter((seconds) => seconds !== undefined)
      if (!past.length) continue
      const usual = median(past)
      if (elapsed > 2 * usual && elapsed - usual >= SLOW_BY) step.usual = usual
    }
}

const load = (file: string): Cache => {
  try {
    return JSON.parse(readFileSync(file, 'utf8')) as Cache
  } catch {
    // No cache yet, or a broken one: it is filled again.
    return { entries: {} }
  }
}

const save = (file: string, cache: Cache) => {
  const newest = Object.entries(cache.entries)
    .sort(([, a], [, b]) => b.at - a.at)
    .slice(0, 60)
  mkdirSync(dirname(file), { recursive: true })
  const partial = `${file}.${process.pid}`
  writeFileSync(partial, JSON.stringify({ ...cache, entries: Object.fromEntries(newest) }))
  renameSync(partial, file)
}

const clock = (milliseconds: number) =>
  new Date(milliseconds).toLocaleTimeString('es-AR', { hour: '2-digit', minute: '2-digit' })

export async function readCi({
  repo,
  cacheFile,
  fetch: ask = fetch,
  now: time = Date.now,
  covers,
  asking = false,
}: {
  repo: string
  cacheFile: string
  fetch?: typeof fetch
  now?: () => number
  /** Whether a run of this commit checked the code that is pushed now. */
  covers?: ((sha: string) => boolean) | undefined
  /** Someone wants new data now: only the reserve holds a request back. */
  asking?: boolean | undefined
}): Promise<CiReport> {
  const now = time()
  const cache = load(cacheFile)
  let note: string | undefined
  let running = 0

  /** The kept answer while it serves; else a new one, if the quota allows it. */
  async function get<Body>(
    path: string,
    slim: (body: Body) => Body,
    final: (body: Body, at: number) => boolean,
  ): Promise<Body | undefined> {
    const kept = cache.entries[path]
    const body = kept?.body as Body | undefined
    if (kept && (final(body as Body, kept.at) || (!asking && now - kept.at < FRESH))) return body
    const quota = cache.reset !== undefined && now < cache.reset ? cache.remaining : undefined
    const spare = quota === undefined ? undefined : quota - RESERVE
    if (spare !== undefined && spare <= 0) {
      note = `Quedan ${quota} consultas; vuelven a las ${clock(cache.reset ?? now)}`
      return body
    }
    const wait =
      spare !== undefined && spare < LOW
        ? Math.max(FRESH, (((cache.reset ?? now) - now) * (1 + running)) / spare)
        : FRESH
    if (!asking && kept && now - kept.at < wait) return body
    try {
      const response = await ask(`https://api.github.com/repos/${repo}/${path}`, {
        headers: { accept: 'application/vnd.github+json', 'user-agent': 'ci-status' },
        signal: AbortSignal.timeout(10_000),
      })
      const remaining = response.headers.get('x-ratelimit-remaining')
      const reset = response.headers.get('x-ratelimit-reset')
      if (remaining !== null) cache.remaining = Number(remaining)
      if (reset !== null) cache.reset = Number(reset) * 1000
      if (!response.ok) throw new Error(`GitHub respondió ${response.status}`)
      const fresh = slim((await response.json()) as Body)
      cache.entries[path] = { at: now, body: fresh }
      return fresh
    } catch (error) {
      note = messageOf(error)
      return body
    }
  }

  const listPath = 'actions/runs?per_page=30'
  const list =
    (
      await get<{ workflow_runs: ApiRun[] }>(
        listPath,
        // The whole answer is hundreds of kilobytes.
        ({ workflow_runs }) => ({
          workflow_runs: workflow_runs.map((run) => ({
            id: run.id,
            name: run.name,
            display_title: run.display_title,
            status: run.status,
            conclusion: run.conclusion,
            event: run.event,
            head_branch: run.head_branch,
            head_sha: run.head_sha,
            run_attempt: run.run_attempt,
            run_started_at: run.run_started_at,
            updated_at: run.updated_at,
            html_url: run.html_url,
          })),
        }),
        () => false,
      )
    )?.workflow_runs ?? []
  running = list.filter(isRunning).length

  const jobsPath = (run: ApiRun) => `actions/runs/${run.id}/attempts/${run.run_attempt}/jobs`
  const jobsOf = async (run: ApiRun) =>
    (
      await get<{ jobs: ApiJob[] }>(
        jobsPath(run),
        (body) => body,
        // Final if read after the run ended: before that, `deploy` may not be listed yet.
        (body, at) =>
          !isRunning(run) &&
          at >= Date.parse(run.updated_at) &&
          body.jobs.every((job) => !isRunning(job)),
      )
    )?.jobs ?? []

  const annotationsOf = async (job: ApiJob) => {
    const found =
      (await get<Annotation[]>(
        `check-runs/${job.id}/annotations`,
        (body) => body,
        () => true,
      )) ?? []
    const failures = found
      .filter((one) => one.annotation_level === 'failure')
      .map((one) => clean(one.message))
    const told = failures.filter((text) => !text.startsWith('Process completed with exit code'))
    return told.length ? told : failures
  }

  const newest = list.find((run) => run.name === 'CI' && isOurs(run))
  const backup = list.find((run) => run.name === 'Backup')
  const runs: Run[] = []
  for (const [index, run] of list.entries()) {
    if (index >= SHOWN && !isRunning(run) && run !== newest && run !== backup) continue
    const jobs: Job[] = []
    let raw: ApiJob[] = []
    if (isOurs(run) && (run === newest || isRunning(run))) {
      raw = await jobsOf(run)
      for (const job of raw)
        jobs.push({
          ...partOf(job, now),
          steps: (job.steps ?? []).map((step) => partOf(step, now)),
          // A job that hits its time limit ends as cancelled.
          annotations: [...FAILED, 'cancelled'].includes(job.conclusion ?? '')
            ? await annotationsOf(job)
            : [],
        })
    }
    let left: number | undefined
    if (isRunning(run)) {
      const history: ApiJob[][] = []
      const same = list.filter((one) => one.conclusion === 'success' && kindOf(one) === kindOf(run))
      for (const past of same.slice(0, HISTORY)) history.push(await jobsOf(past))
      left = timeLeft(jobs, history)
      markSlow(jobs, raw, history, cache.entries[jobsPath(run)]?.at ?? now)
    }
    runs.push({
      id: run.id,
      name: clean(run.name),
      title: clean(run.display_title ?? ''),
      event: run.event,
      started: run.run_started_at,
      status: run.status,
      conclusion: run.conclusion,
      seconds: secondsBetween(run.run_started_at, isRunning(run) ? now : run.updated_at),
      branch: clean(run.head_branch),
      sha: run.head_sha,
      url: run.html_url,
      jobs,
      left,
    })
  }

  const behind = !!newest && !!covers && !covers(newest.head_sha)
  if (behind) note ??= 'Todavía no hay un run del último código de origin/main'
  save(cacheFile, cache)
  const listed = cache.entries[listPath]
  return {
    runs,
    age: listed && Math.round((now - listed.at) / 1000),
    remaining: cache.remaining,
    note,
    behind,
  }
}

/** 0 if the newest commit with CI is green, 1 if it failed, 2 if it runs or cannot be known. */
export function exitCodeOf({ runs, note }: CiReport) {
  const ci = runs.filter((run) => run.name === 'CI' && isOurs(run))
  const same = ci.filter((run) => run.sha === ci[0]?.sha)
  const passed = same.filter((run) => run.conclusion === 'success')
  // A failure counts unless a run that started later passed the same commit.
  const failures = same.filter(
    (run) =>
      FAILED.includes(run.conclusion ?? '') && !passed.some((one) => one.started > run.started),
  )
  if (failures.length) return 1
  return passed.length && !same.some(isRunning) && !note ? 0 : 2
}

const duration = (seconds: number | undefined) =>
  seconds === undefined
    ? ''
    : `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

const marks: Record<string, [string, Style]> = {
  success: ['✔', 'green'],
  failure: ['✖', 'red'],
  timed_out: ['✖', 'red'],
  startup_failure: ['✖', 'red'],
  cancelled: ['⊘', 'yellow'],
  skipped: ['–', 'dim'],
}

export function formatReport({ runs, age, remaining, note }: CiReport, plain = true) {
  let text = ''
  const terminal = createTerminal({ plain, write: (more) => (text += more) })
  const mark = ({ status, conclusion }: Part) => {
    const [icon, style] =
      status === 'completed'
        ? (marks[conclusion ?? ''] ?? ['?', 'yellow'])
        : status === 'in_progress'
          ? ['●', 'yellow' as const]
          : ['○', 'dim' as const]
    return terminal.paint(style, icon)
  }

  for (const run of runs) {
    const left = isRunning(run)
      ? run.left === undefined
        ? ' · sin estimación'
        : ` · faltan ~${duration(run.left)}`
      : ''
    terminal.line(
      `${mark(run)} ${run.name} · ${run.branch} · ${run.sha.slice(0, 7)} · ${duration(run.seconds)}${left}`,
    )
    for (const job of run.jobs) {
      terminal.line(`  ${mark(job)} ${job.name} ${duration(job.seconds)}`)
      // The steps that matter: where it is or where it broke.
      for (const step of job.steps)
        if (
          step.status === 'in_progress' ||
          [...FAILED, 'cancelled'].includes(step.conclusion ?? '')
        )
          terminal.line(`    ${mark(step)} ${step.name} ${duration(step.seconds)}`)
      for (const annotation of job.annotations) terminal.line(annotation.replace(/^/gm, '      '))
    }
    if (run.jobs.length) terminal.line(`  ${run.url}`)
  }
  if (note) terminal.line(`⚠ ${note}`)
  if (age === undefined) terminal.line('Sin datos')
  else terminal.line(`Datos de hace ${duration(age)} · quedan ${remaining ?? '?'} consultas`)
  return text
}

/** The runs of the repository in `root`, through the cache of this computer. */
export async function readGitCi(root: string, asking = false) {
  const git = (...args: string[]) =>
    execFileSync('git', args, { cwd: root, encoding: 'utf8', stdio: 'pipe' })
  // The same files that `paths-ignore` of the workflow skips: a push of only those starts no run.
  const unchecked = ['KANBAN.md', 'CLAUDE_HANDOFF.md', 'CLAUDE.md', 'AGENTS.md', 'docs', '.claude']
  return readCi({
    asking,
    repo: repoOf(git('remote', 'get-url', 'origin')),
    cacheFile: join(root, 'node_modules/.cache/finance-wolf/ci.json'),
    covers: (sha) => {
      try {
        git('diff', '--quiet', sha, 'origin/main', '--', '.', ...unchecked.map((p) => `:!${p}`))
        return true
      } catch {
        return false
      }
    },
  })
}

async function main() {
  const report = await readGitCi(fileURLToPath(new URL('../', import.meta.url)))
  process.stdout.write(formatReport(report, isPlain(process.stdout)))
  process.exitCode = exitCodeOf(report)
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  // Never 1, which says that CI failed.
  await main().catch((error: unknown) => {
    console.error(messageOf(error))
    process.exitCode = 2
  })
}
