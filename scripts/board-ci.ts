// The CI section of `npm run board`: when GitHub is asked and how the runs look. The asking itself,
// with its cache and budget, is the one of `npm run ci`.
import { execFileSync } from 'node:child_process'
import { readGitCi, type CiReport, type Job, type Part, type Run } from './ci.ts'
import { messageOf } from './terminal.ts'

/** How long after a push GitHub may take to list its run. */
const LISTING = 120_000

export type CiView = { report: CiReport | undefined; error: string | undefined }

/**
 * Asks on request (the page opening, "Actualizar"), while a run is in progress and, after the local
 * refs change, until a new run shows up. Otherwise it keeps the last answer.
 */
export function createCiWatch({
  read,
  refs,
  now = Date.now,
}: {
  read: (asked: boolean) => Promise<CiReport>
  refs: () => string
  now?: () => number
}) {
  let view: CiView | undefined
  let readAt = 0
  let seen: string | undefined
  let until = 0
  let known = new Set<number>()
  let asking: Promise<void> | undefined

  const ask = async (asked: boolean) => {
    try {
      const report = await read(asked)
      view = { report, error: undefined }
      if (report.runs.some((run) => !known.has(run.id))) until = 0
    } catch (error) {
      view = { report: view?.report, error: messageOf(error) }
    }
    readAt = now()
  }

  return async (asked = false): Promise<CiView> => {
    let current = seen
    try {
      current = refs()
    } catch {
      // Without Git there is nothing to follow; `read` says what is wrong.
    }
    if (seen !== undefined && current !== seen) {
      until = now() + LISTING
      known = new Set(view?.report?.runs.map((run) => run.id))
    }
    seen = current
    const running = view?.report?.runs.some((run) => run.status !== 'completed')
    if (asked || !view || running || view.report?.behind || now() < until) {
      // A question already on its way may answer with what was kept.
      if (asked) await asking
      asking ??= ask(asked).finally(() => (asking = undefined))
      await asking
    }
    const { report, error } = view!
    const passed = Math.round((now() - readAt) / 1000)
    return {
      report: report?.age === undefined ? report : { ...report, age: report.age + passed },
      error,
    }
  }
}

export const watchGitCi = (root: string) =>
  createCiWatch({
    read: (asked) => readGitCi(root, asked),
    refs: () =>
      execFileSync('git', ['for-each-ref', '--format=%(refname) %(objectname)'], {
        cwd: root,
        encoding: 'utf8',
        stdio: 'pipe',
      }),
  })

const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

const duration = (seconds: number) =>
  `${Math.floor(seconds / 60)}:${String(seconds % 60).padStart(2, '0')}`

const months = 'ene feb mar abr may jun jul ago sep oct nov dic'.split(' ')

/** When something ended, in the time of this computer. */
const endOf = (started: string, seconds: number) => {
  const end = new Date(Date.parse(started) + seconds * 1000)
  const minutes = String(end.getMinutes()).padStart(2, '0')
  return `${end.getDate()} ${months[end.getMonth()]} · ${end.getHours()}:${minutes}`
}

/** A time that the page counts up or down by itself. */
const ticking = (way: 'up' | 'down', seconds: number) =>
  `<time data-${way}="${seconds}">${duration(seconds)}</time>`

const marks: Record<string, [string, string]> = {
  success: ['✔', 'accent'],
  failure: ['✖', 'red'],
  timed_out: ['✖', 'red'],
  startup_failure: ['✖', 'red'],
  cancelled: ['⊘', 'amber'],
  skipped: ['–', 'muted'],
}

const isRunning = ({ status }: Part) => status !== 'completed'

const mark = ({ status, conclusion }: Part) => {
  const [icon, colour] =
    status === 'completed'
      ? (marks[conclusion ?? ''] ?? ['?', 'amber'])
      : status === 'in_progress'
        ? ['●', 'amber']
        : ['○', 'muted']
  return `<span class="mark" style="color:var(--${colour})">${icon}</span>`
}

/** How long something took or is taking, the figure to look at first. */
const took = (seconds: number, running: boolean, colour?: string) =>
  `<span class="dur${running ? ' now' : ''}"${colour ? ` style="color:var(--${colour})"` : ''}>${running ? ticking('up', seconds) : duration(seconds)}</span>`

const timeOf = (part: Part) =>
  part.seconds === undefined ? '' : took(part.seconds, part.status === 'in_progress')

const line = (part: Part) => {
  const slow =
    part.usual === undefined
      ? ''
      : ` <span style="color:var(--amber)">⚠️ suele tardar ${duration(part.usual)}</span>`
  return `${mark(part)} ${escape(part.name)} ${timeOf(part)}${slow}`
}

const jobOf = (run: Run, job: Job, name = job.name) => {
  const done = job.steps.filter((step) => !isRunning(step)).length
  const failed = ['failure', 'timed_out', 'startup_failure', 'cancelled'].includes(
    job.conclusion ?? '',
  )
  const progress =
    job.status === 'in_progress' && job.steps.length
      ? `<progress max="${job.steps.length}" value="${done}"></progress>`
      : ''
  const steps = job.steps.map((step) => `<li>${line(step)}</li>`).join('')
  const slow = job.steps.some((step) => step.usual !== undefined) ? ' ⚠️' : ''
  const errors = job.annotations.map((text) => `<pre>${escape(text)}</pre>`).join('')
  // The status is part of the key, so that a job that breaks opens by itself.
  const key = escape(`ci:${run.id}:${job.name}:${job.status}`)
  return `<details class="job" data-key="${key}"${failed ? ' open' : ''}><summary>${line({ ...job, name })}${slow}${progress}</summary><ul>${steps}</ul>${errors}</details>`
}

/** The jobs as they run: the checks side by side, the e2e ones in one frame, and then the deploy. */
const pipeOf = (run: Run) => {
  if (!run.jobs.length) return ''
  const matrix = run.jobs.filter((job) => job.name.startsWith('e2e ('))
  const alone = run.jobs.filter((job) => !matrix.includes(job) && job.name !== 'deploy')
  const deploy = run.jobs.find((job) => job.name === 'deploy')
  const done = matrix.filter((job) => !isRunning(job)).length
  const group = matrix.length
    ? `<div class="group"><small>e2e · ${done}/${matrix.length}</small>${matrix
        .map((job) => jobOf(run, job, /^e2e \(([^,)]+)/.exec(job.name)?.[1] ?? job.name))
        .join('')}</div>`
    : ''
  const after = deploy
    ? `<div class="join"></div><div class="lane">${jobOf(run, deploy)}</div>`
    : ''
  return `<div class="pipe"><div class="lane">${alone.map((job) => jobOf(run, job)).join('')}${group}</div>${after}</div>`
}

/** The commit as the title of its run, the card it belongs to in front. */
const titleOf = (title: string) => {
  const [, text = title, card] = /^(.*?)\s*\(([A-Z]+-\d+[A-Z]?)\)$/.exec(title) ?? []
  const chip = card ? `<span class="chip">${card}</span> ` : ''
  return title ? `<div class="title">${chip}${escape(text)}</div>` : ''
}

const outside = (url: string, text: string, kind?: string) =>
  `<a${kind ? ` class="${kind}"` : ''} href="${escape(url)}" target="_blank" rel="noreferrer">${text}</a>`

// A deploy is asked for with a tag or from "Run workflow", and retrying the run asks again.
const deploys = (run: Run) =>
  run.name === 'CI' && (run.branch.startsWith('deploy-') || run.event === 'workflow_dispatch')

/** What a run is for, as a coloured label. With a `url`, the label opens the run. */
const labelOf = (run: Run, url?: string) => {
  const kind = deploys(run) ? 'deploy' : run.name === 'Backup' ? 'backup' : 'ci'
  const text = kind === 'ci' ? escape(run.name) : kind.toUpperCase()
  return url ? outside(url, `${text} ↗`, `wf ${kind}`) : `<span class="wf ${kind}">${text}</span>`
}

const runOf = (run: Run) => {
  const left = !isRunning(run)
    ? ''
    : run.left === undefined
      ? ' · sin estimación'
      : ` · faltan ~${ticking('down', run.left)}`
  // A running total keeps the colour of what is running.
  const colour = isRunning(run) ? undefined : (marks[run.conclusion ?? '']?.[1] ?? 'amber')
  const time = run.seconds === undefined ? '' : ` ${took(run.seconds, isRunning(run), colour)}`
  const failed = ['failure', 'timed_out', 'startup_failure', 'cancelled'].includes(
    run.conclusion ?? '',
  )
  const warning =
    failed && deploys(run) ? ' <span class="muted">⚠️ puede volver a deployar</span>' : ''
  const url = run.url.startsWith('https://github.com/') ? run.url : undefined
  const retry = failed && url ? ` ${outside(url, 'Reintentar en GitHub')}${warning}` : ''
  const at =
    isRunning(run) || run.seconds === undefined
      ? ''
      : `<span class="at">${endOf(run.started, run.seconds)}</span>`
  const row = `<div class="row">${mark(run)} ${labelOf(run, url)}${time}${at}${left}${retry}</div>`
  const head = `<div class="run">${titleOf(run.title)}${row}</div>`
  return head + pipeOf(run)
}

/** One run in a line or two, for the side of the page: the one running, or else the newest CI one. */
const miniOf = (runs: Run[]) => {
  const run = runs.find(isRunning) ?? runs.find((one) => one.name === 'CI')
  if (!run) return 'CI · sin datos'
  const left =
    isRunning(run) && run.left !== undefined ? ` · faltan ~${ticking('down', run.left)}` : ''
  const time = !left && run.seconds !== undefined ? ` · ${duration(run.seconds)}` : ''
  return `<div>${mark(run)} ${labelOf(run)}${left}${time}</div>${titleOf(run.title)}`
}

/** What goes inside the CI section. */
export function renderCi({ report, error }: CiView) {
  const age =
    report?.age === undefined
      ? 'Sin datos'
      : `Datos de hace ${ticking('up', report.age)} · quedan ${report.remaining ?? '?'} consultas`
  const notes = [error, report?.note]
    .filter((note) => note !== undefined)
    .map((note) => `<p class="note">⚠️ ${escape(note)}</p>`)
    .join('')
  const all = report?.runs ?? []
  // The ones with jobs are the ones to watch; the rest only take room.
  const watched = all.filter((run, index) => index === 0 || run.jobs.length)
  const older = all.filter((run) => !watched.includes(run))
  const fold = older.length
    ? `<details data-key="ci:older"><summary>Anteriores · ${older.length}</summary>${older.map(runOf).join('')}</details>`
    : ''
  const runs = watched.map(runOf).join('') + fold
  return `<template class="mini">${miniOf(report?.runs ?? [])}</template><div class="bar"><span class="muted">${age}</span><button type="button" data-refresh>Actualizar</button></div>${notes}${runs}`
}
