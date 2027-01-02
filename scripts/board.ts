// `npm run board`: the numbers, the phases, the Kanban, the pending tasks, the ideas and the archived
// cards on one page, read from the
// .md files, which stay the only source and are never written. It keeps running, and the open page
// follows their changes.
import { spawnSync } from 'node:child_process'
import { createHash, randomBytes } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'
import { createBackup } from './board-backup.ts'
import { renderCi, watchGitCi } from './board-ci.ts'

export type Sources = {
  roadmap: string
  kanban: string
  ideas: string
  handoff: string
  archive: string
}
export type Card = {
  id: string
  size: string
  title: string
  details: string[]
  type?: string
  summary?: string
}
export type Archived = {
  id: string
  title: string
  text: string
  details: string[]
  type?: string
  summary?: string
}
export type Phase = {
  name: string
  goal: string
  criteria: string[]
  current: boolean
  cards: number
}
export type Board = {
  phases: Phase[]
  pending: { kind: string; text: string }[]
  next: Card[]
  doing: Card[]
  review: Card[]
  later: { name: string; cards: Card[] }[]
  ideas: { title: string; text: string }[]
  archived: Archived[]
  missing: string[]
}

type Section = { name: string; body: string }

/** The `## ` sections of a file. */
const sectionsOf = (markdown: string): Section[] =>
  markdown
    .split(/^## /m)
    .slice(1)
    .map((part) => {
      const [name = '', ...body] = part.split('\n')
      return { name: name.trim(), body: body.join('\n') }
    })

const isCurrent = ({ name }: { name: string }) => name.includes('(current)')

const oneLine = (text: string) => text.replace(/\s+/g, ' ').trim()

/** The top level bullets of a text, each joined with its indented lines. */
const bulletsOf = (text: string) =>
  [...text.matchAll(/^- (.*(?:\n[ \t]+\S.*)*)/gm)].map(([, item = '']) => oneLine(item))

/** The `Type:` and `Summary:` lines of a card, apart from the rest of its description. */
const describedBy = (bullets: string[]) => {
  const value = (label: string) =>
    bullets.find((bullet) => bullet.startsWith(`${label}: `))?.slice(label.length + 2)
  const type = value('Type')
  const summary = value('Summary')
  return {
    details: bullets.filter((bullet) => !/^(Type|Summary): /.test(bullet)),
    ...(type && { type }),
    ...(summary && { summary }),
  }
}

/** The cards of a section, each with the bullets indented under it. */
const cardsOf = (body = ''): Card[] =>
  [...body.matchAll(/^- \*\*(\S+) \((S|M|L)\) ([^*]+)\*\*.*((?:\n(?:[ \t]+.*)?)*)/gm)].map(
    ([, id = '', size = '', title = '', under = '']) => ({
      id,
      size,
      title: oneLine(title),
      ...describedBy(bulletsOf(under.replace(/^ {2}/gm, ''))),
    }),
  )

/** The finished cards of the archive: `**ID** title` or `**ID — title** → text`, with their sub-bullets. */
const archivedOf = (markdown: string): Archived[] =>
  markdown
    .split(/^(?=##? )/m)
    .filter((part) => /^(# Finished|## Done|## Phase )/.test(part))
    .flatMap((part) => [...part.matchAll(/^- (.*(?:\n[ \t]+(?!- )\S.*)*)((?:\n(?:[ \t]+.*)?)*)/gm)])
    .flatMap(([, item = '', under = '']) => {
      const [, id = '', name, rest = ''] =
        /^\*\*([A-Z]+-\d+[A-Z]?)(?: — ([^*]+))?\*\*\s*(?:→\s*)?(.*)$/.exec(oneLine(item)) ?? []
      const about = describedBy(bulletsOf(under.replace(/^ {2}/gm, '')))
      return id ? [{ id, title: name ?? rest, text: name ? rest : '', ...about }] : []
    })

/** The paragraph that starts with this label, without it. */
const after = (body: string, label: string) => {
  const at = body.indexOf(label)
  return at < 0 ? '' : oneLine(body.slice(at + label.length).split(/\n\s*\n/)[0] ?? '')
}

export function readBoard({ roadmap, kanban, ideas, handoff, archive }: Sources): Board {
  const missing: string[] = []
  const find = (sections: Section[], name: string, label: string) => {
    const found = sections.find((section) => section.name.startsWith(name))
    if (!found) missing.push(label)
    return found?.body ?? ''
  }

  const planned = sectionsOf(roadmap).filter(({ name }) => name.startsWith('Phase '))
  if (!planned.some(isCurrent)) missing.push('docs/ROADMAP.md: current phase')

  const sections = sectionsOf(kanban)
  const doing = cardsOf(find(sections, 'In Progress', 'KANBAN.md: In Progress'))
  const review = cardsOf(find(sections, 'Review', 'KANBAN.md: Review'))
  const verify = bulletsOf(find(sections, 'To verify', 'KANBAN.md: To verify'))
  const next = cardsOf(find(sections.filter(isCurrent), 'Phase', 'KANBAN.md: current phase'))
  const other = sections.filter(
    ({ name }) => /^(Phase|No phase)/.test(name) && !isCurrent({ name }),
  )

  const now = find(sectionsOf(handoff), 'Now', 'CLAUDE_HANDOFF.md: Now')
  const waiting = bulletsOf(now)
    .filter((item) => item.startsWith('**Pending:**'))
    .map((item) => ({ kind: 'Pendiente', text: item.replace('**Pending:**', '').trim() }))

  const later = other.map(({ name, body }) => ({ name, cards: cardsOf(body) }))
  const phases = planned.map((section) => {
    const { name, body } = section
    const current = isCurrent(section)
    const number = name.split(':')[0]
    const criteria = body.split('**Exit criteria**')[1]?.split(/^\*\*/m)[0] ?? ''
    return {
      name: name.replace(' (current)', ''),
      goal: after(body, '**Goal:**'),
      criteria: current ? bulletsOf(criteria) : [],
      current,
      cards: current
        ? next.length
        : (later.find((found) => found.name.split(':')[0] === number)?.cards.length ?? 0),
    }
  })
  const loose = later
    .filter(({ name }) => name.startsWith('No phase'))
    .map(({ name, cards }) => ({
      name,
      goal: '',
      criteria: [],
      current: false,
      cards: cards.length,
    }))

  return {
    phases: [...phases, ...loose],
    pending: [
      ...waiting,
      ...verify.map((text) => ({ kind: 'Verificar', text })),
      ...other.flatMap(({ name, body }) => {
        const text = after(body, '**Before starting, ask the owner:**')
        return text ? [{ kind: name.split(':')[0] ?? name, text }] : []
      }),
    ],
    next,
    doing,
    review,
    later,
    archived: archivedOf(archive),
    ideas: bulletsOf(ideas).map((text) => ({
      title: (text.split(/ \(20\d\d|: |\. /)[0] ?? text).replace(/[:.]$/, ''),
      text,
    })),
    missing,
  }
}

const escape = (text: string) =>
  text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;')

/** Bold, code and links (as their text) of a line of Markdown. */
const inline = (text: string) =>
  escape(text)
    .replace(/\[([^\]]+)\]\([^)]*\)/g, '$1')
    .replace(/`([^`]+)`/g, '<code>$1</code>')
    .replace(/\*\*([^*]+)\*\*/g, '<b>$1</b>')

// Its own dark look, on purpose not the app's tokens.
const style = `
:root{color-scheme:dark;--bg:#08090b;--panel:#101216;--raised:#171a20;--line:#ffffff14;--text:#edeef0;--muted:#8b909c;--accent:#2dd4a7;--violet:#8b7cf6;--amber:#f5b544;--blue:#5aa2ff;--red:#f8716f;--pink:#f472b6}
*{box-sizing:border-box}html{scroll-behavior:smooth}
body{margin:0;background:var(--bg);color:var(--text);font:14px/1.5 Inter,ui-sans-serif,system-ui,sans-serif;display:grid;grid-template-columns:220px minmax(0,1fr)}
nav{position:sticky;top:0;height:100vh;border-right:1px solid var(--line);padding:20px 12px}
.brand{display:flex;gap:10px;align-items:center;font-weight:650;padding:0 10px 20px}
.logo{width:22px;height:22px;border-radius:7px;background:linear-gradient(135deg,#7c3aed,#4f46e5,#06b6d4)}
nav a{display:flex;justify-content:space-between;padding:8px 10px;border-radius:8px;color:var(--muted);text-decoration:none}
nav a:hover{background:var(--raised);color:var(--text)}
main{padding:28px 36px 60px;max-width:1200px;width:100%}
h1{margin:0;font-size:26px;letter-spacing:-.02em}
h2{margin:32px 0 12px;font-size:12px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted)}
.muted{color:var(--muted)}code{font-size:.9em;color:var(--accent)}
.numbers{display:grid;grid-template-columns:1.6fr 1fr 1fr 1fr;gap:14px;margin-top:22px}
.number{display:flex;flex-direction:column;background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:14px 18px;color:inherit;text-decoration:none}
.number:hover,a.step:hover{background:var(--raised)}
.number span,.number small{color:var(--muted)}.number strong{font-size:32px;line-height:1.2}
.you strong{font-size:52px}.warn{border-color:var(--amber)}.warn strong{color:var(--amber)}
.bad{border-color:var(--red)}.bad strong{color:var(--red)}
.line{display:flex;margin-top:22px}
.step{flex:1;border-top:3px solid var(--line);padding:10px 10px 8px 0;color:var(--muted);text-decoration:none}
.step.current{flex:2;border-color:var(--accent);color:var(--text);font-weight:600}
.goal{margin:6px 0 10px;max-width:75ch}
.section>summary{margin:32px 0 12px;font-size:12px;text-transform:uppercase;letter-spacing:.08em;color:var(--muted)}
button{font:inherit;color:var(--muted);background:var(--raised);border:1px solid var(--line);border-radius:8px;padding:4px 10px;cursor:pointer}
.card{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:20px}
.row{display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-top:1px solid var(--line)}
.tag{font-size:11px;font-weight:600;padding:1px 8px;border-radius:99px;border:1px solid var(--line);white-space:nowrap;color:var(--c,var(--muted))}
.cols{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
.col{background:#ffffff05;border-radius:14px;padding:10px}
.col header{display:flex;gap:8px;align-items:center;padding:4px 6px;font-weight:600}
.dot{width:9px;height:9px;border-radius:50%;background:var(--c);box-shadow:0 0 10px var(--c)}
.task{background:var(--raised);border:1px solid var(--line);border-radius:10px;padding:12px;margin-top:8px}
.task{border-left:4px solid var(--c,var(--line));font-size:15px;font-weight:600}
.task small{display:flex;justify-content:space-between;align-items:center;margin-bottom:8px}
.id{font:12px ui-monospace,monospace;color:var(--muted)}
.task .tag{background:color-mix(in srgb,var(--c) 18%,transparent);border-color:var(--c)}
details.task{padding:0;margin-bottom:0}.task summary{list-style:none;padding:14px}
.task summary::-webkit-details-marker{display:none}
.holds{display:flex;flex-wrap:wrap;gap:6px;margin-top:10px;font-size:12px}
.holds::after{content:'▾ ver';margin-left:auto;color:var(--muted);font-weight:400}.task[open] .holds::after{content:'▴ cerrar'}
.holds span{padding:1px 9px;border-radius:99px;background:color-mix(in srgb,var(--c) 16%,transparent)}
.task[open] .holds span{display:none}
.task .about{padding:0 10px 12px;font-size:13.5px;font-weight:400;overflow-wrap:anywhere}
.part{margin-top:10px;padding:10px 12px;border-radius:10px;background:color-mix(in srgb,var(--c,var(--muted)) 10%,transparent)}
.task h4{margin:0 0 8px;font-size:12px;text-transform:uppercase;letter-spacing:.06em;color:var(--c)}
.task ul{margin:0;padding-left:16px}.task li+li{margin-top:8px}.task li::marker{color:var(--c,var(--muted))}
.why{--c:var(--amber)}.acceptance{--c:var(--accent)}.scope{--c:var(--red)}.questions{--c:var(--blue)}
.clamp{margin:0;padding:10px 0;border-top:1px solid var(--line)}.clamp summary{display:flex;gap:10px;align-items:flex-start;font-weight:400}
.clamp:not([open]) .text{display:-webkit-box;-webkit-line-clamp:2;-webkit-box-orient:vertical;overflow:hidden}
.empty{border:1px dashed var(--line);border-radius:10px;padding:18px;margin-top:8px;text-align:center;color:var(--muted)}
details{margin-bottom:8px;scroll-margin-top:16px}summary{cursor:pointer;font-weight:600}details details{margin:0;padding:8px 0;border-top:1px solid var(--line)}details details summary{font-weight:400}
.ref{color:var(--accent)}
input{font:inherit;width:100%;margin:12px 0;padding:8px 10px;color:var(--text);background:var(--raised);border:1px solid var(--line);border-radius:8px}
.archive{list-style:none;margin:0;padding:0}.archive li{padding:8px 0;border-top:1px solid var(--line)}
dialog{width:min(640px,92vw);max-height:85vh;padding:0;color:var(--text);background:var(--panel);border:1px solid var(--line);border-radius:16px}
dialog::backdrop{background:#000a}dialog>div{padding:18px 20px}dialog form{float:right}dialog h3{margin:8px 0 12px;font-size:17px}
dialog ul{margin:0;padding-left:16px}dialog li+li{margin-top:8px}dialog h4{margin:0 0 8px;font-size:12px;text-transform:uppercase;color:var(--c)}
.filters{display:flex;flex-wrap:wrap;gap:8px;margin-bottom:12px}.filters [aria-pressed=true]{color:var(--text);border-color:var(--accent)}
.task[hidden]{display:none}.tag.stage{display:inline-block;margin-top:8px}.filters{align-items:center;color:var(--muted)}.gist{display:block;margin-top:8px;font-size:13px;font-weight:400;color:var(--muted)}
.kind{display:inline-block;margin-right:6px;padding:2px 10px;border-radius:6px;font:700 13px/1.5 Inter,ui-sans-serif,system-ui,sans-serif;color:var(--bg);background:var(--c)}
.task[data-type=App]{border-left:8px solid var(--blue)}.task[data-type=Tools]{border-left:8px solid var(--amber)}.task[data-type=Security]{border-left:8px solid var(--red)}.task[data-type=Docs]{border-left:8px solid var(--violet)}
.warning{border-color:var(--amber);margin-top:16px}
.bar .muted{font-size:13px}#ci .bar{display:flex;justify-content:space-between;align-items:center;gap:10px}#ci .run{padding:10px 0 4px;border-top:1px solid var(--line);margin-top:10px}#ci a{color:var(--accent);margin-left:8px}
#ci .row>.dur{border:1px solid;border-radius:7px;padding:0 8px}#ci .at{margin-left:8px;font-size:13px;color:var(--muted);font-variant-numeric:tabular-nums}#ci .row{display:flex;flex-wrap:wrap;align-items:center;column-gap:4px}
.dur{font:700 16px ui-monospace,monospace;font-variant-numeric:tabular-nums;margin-left:8px;color:var(--blue)}.dur.now{color:var(--amber)}
#ci .job>summary .dur{float:right}#ci .job li .dur{font-size:13px}#ci-mini .dur{font-size:14px}
.pipe{display:flex;align-items:center;margin:10px 0}.lane{display:flex;flex-direction:column;gap:8px;flex:1;min-width:0;max-width:420px}.join{width:32px;border-top:2px solid var(--line)}
.group{border:1px solid var(--line);border-radius:12px;padding:8px;display:flex;flex-direction:column;gap:6px}.group small{color:var(--muted);font-weight:600}
#ci .job{margin:0;padding:8px 12px;background:var(--raised);border:1px solid var(--line);border-radius:10px}.job summary{font-weight:400}#ci .job summary{font-weight:500}
.job ul{list-style:none;margin:4px 0;padding-left:18px}.mark{display:inline-block;width:1.2em}.note{color:var(--amber);margin:8px 0 0}
#ci-mini{display:block;background:var(--panel);border:1px solid var(--line);margin:4px 0;font-size:12px}#ci-mini .title{font-weight:400;font-size:12px}
#ci .title{font-size:15px;font-weight:650;margin-bottom:2px}.chip{font:600 12px ui-monospace,monospace;padding:1px 8px;border-radius:6px;color:var(--bg);background:var(--violet)}
#ci .chip,#ci-mini .chip{color:var(--muted);background:none;border:1px solid var(--line)}
.wf{display:inline-block;padding:1px 10px;border-radius:7px;font-size:13px;font-weight:800;letter-spacing:.04em;color:var(--bg);background:var(--blue)}.wf.deploy{background:var(--pink)}.wf.backup{background:var(--violet)}#ci a.wf{margin:0 4px 0 2px;color:var(--bg);text-decoration:none}
.said{margin:10px 0 0}.said:empty{display:none}.said pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;color:var(--muted);margin:6px 0 0}
progress{width:110px;height:8px;margin:0 4px 0 10px;accent-color:var(--amber)}#ci pre{white-space:pre-wrap;overflow-wrap:anywhere;font-size:12px;color:var(--red);margin:6px 0 6px 18px}
.offline{display:none}.stopped .offline{display:block}.stopped .live{display:none}
@media (max-width:800px){.line{flex-direction:column}body{display:block}nav{display:none}.numbers{grid-template-columns:1fr 1fr}.cols{grid-template-columns:1fr}main{padding:18px}}
`

const sizeColour: Record<string, string> = { S: 'accent', M: 'amber', L: 'violet' }
const kindColour: Record<string, string> = { Pendiente: 'amber', Verificar: 'blue' }

const tag = (text: string, colour = 'violet') =>
  `<span class="tag" style="--c:var(--${colour})">${escape(text)}</span>`

const fold = (key: string, title: string, body: string, attributes = ' class="card"') =>
  `<details${attributes} data-key="${escape(key)}"><summary>${title}</summary>${body}</details>`

/** A part of the page that folds by its title; open until the owner closes it. */
const section = (id: string, title: string, body: string) =>
  fold(`section:${id}`, title, body, ` class="section" id="${id}" open`)

const labelled = /^(Why|Acceptance|Out of scope|Questions): /

// Each label has its own emoji and colour (the class), to be found without reading.
const parts: Record<string, { emoji: string; kind: string }> = {
  Why: { emoji: '💡', kind: 'why' },
  Acceptance: { emoji: '✅', kind: 'acceptance' },
  'Out of scope': { emoji: '🚫', kind: 'scope' },
  Questions: { emoji: '❓', kind: 'questions' },
}

/** The sentences and `;` clauses of a text, without cutting code, bold or parentheses. */
const pointsOf = (text: string) => {
  const points: string[] = []
  let code = false
  let bold = false
  let depth = 0
  let start = 0
  for (const { 0: mark, index } of text.matchAll(
    /`|\*\*|\(|\)|;\s+|(?<!\b(?:e\.g|i\.e|vs))\.\s+(?=[A-Z`])/g,
  )) {
    if (mark === '`') code = !code
    else if (code) continue
    else if (mark === '**') bold = !bold
    else if (mark === '(') depth++
    else if (mark === ')') depth--
    else if (!bold && depth <= 0) {
      points.push(text.slice(start, mark.startsWith('.') ? index + 1 : index))
      start = index + mark.length
    }
  }
  return [...points, text.slice(start)].filter(Boolean)
}

/** The sub-bullets of a card as short points, together under their label. */
const groupsOf = (details: string[]) => {
  const groups = new Map<string, string[]>()
  for (const detail of details) {
    const label = labelled.exec(detail)?.[1] ?? ''
    const points = groups.get(label) ?? []
    groups.set(label, [...points, ...pointsOf(detail.replace(labelled, ''))])
  }
  return [...groups]
}

const describe = (label: string, points: string[]) => {
  const part = parts[label]
  const heading = part ? `<h4>${part.emoji} ${label}</h4>` : ''
  const items = points.map((point) => `<li>${inline(point)}</li>`).join('')
  return `<div class="part${part ? ` ${part.kind}` : ''}">${heading}<ul>${items}</ul></div>`
}

/** What a closed card says it holds: each label with its number of points. */
const holds = (groups: [string, string[]][]) =>
  groups
    .map(([label, points]) => {
      const part = parts[label]
      return part ? `<span class="${part.kind}">${part.emoji} ${points.length}</span>` : ''
    })
    .join('')

const types: Record<string, { emoji: string; colour: string }> = {
  App: { emoji: '📱', colour: 'blue' },
  Tools: { emoji: '🔧', colour: 'amber' },
  Security: { emoji: '🔒', colour: 'red' },
  Docs: { emoji: '📄', colour: 'violet' },
}

const typeTag = (type = '') => {
  const found = types[type]
  return found
    ? `<span class="kind" style="--c:var(--${found.colour})">${found.emoji} ${type}</span>`
    : ''
}

const gist = (summary?: string) =>
  summary ? `<span class="gist">💬 ${inline(summary)}</span>` : ''

const filters = (cards: Card[]) => {
  const buttons = Object.entries(types).map(([type, { emoji }]) => {
    const count = cards.filter((card) => card.type === type).length
    return `<button type="button" data-filter="${type}">${emoji} ${type} ${count}</button>`
  })
  return `<div class="filters">Tipo <button type="button" data-filter="">Todas</button>${buttons.join('')}</div>`
}

/** `phase` is where the card is; `label` is said only of the phases that are not the current one. */
const task = ({ id, size, title, details, type, summary }: Card, phase: string, label = '') => {
  const head = `<small><span>${typeTag(type)} <span class="id">${escape(id)}</span></span>${tag(size, sizeColour[size])}</small>${inline(title)}${gist(summary)}${label ? `<span class="tag stage">${escape(label)}</span>` : ''}`
  const kind = `${type ? ` data-type="${escape(type)}"` : ''} data-phase="${phase}"`
  if (!details.length) return `<div class="task"${kind}>${head}</div>`
  return fold(
    `card:${id}`,
    `${head}<span class="holds">${holds(groupsOf(details))}</span>`,
    `<div class="about">${aboutOf(details)}</div>`,
    ` class="task"${kind}`,
  )
}

const aboutOf = (details: string[]) =>
  groupsOf(details)
    .map(([label, points]) => describe(label, points))
    .join('')

/** What the modal shows of each card, by ID; an open card wins over an archived line with its ID. */
const sheets = ({ next, doing, review, later, archived }: Board) => {
  const found = new Map<string, string>()
  const add = (id: string, state: string, title: string, about: string) => {
    if (found.has(id)) return
    found.set(
      id,
      `<p><span class="id">${escape(id)}</span> ${state}</p><h3>${inline(title)}</h3>${about}`,
    )
  }
  const open = [
    { name: 'En curso', cards: doing },
    { name: 'En revisión', cards: review },
    { name: 'Próxima', cards: next },
    ...later,
  ]
  for (const { name, cards } of open) {
    for (const { id, size, title, details, type, summary } of cards) {
      const state = `${typeTag(type)} ${tag(size, sizeColour[size])} ${tag(name)}`
      add(id, state, title, gist(summary) + aboutOf(details))
    }
  }
  for (const { id, title, text, details, type, summary } of archived) {
    const done = text ? `<p>${inline(text)}</p>` : ''
    const state = `${typeTag(type)} ${tag('Archivada', 'accent')}`
    add(id, state, title, gist(summary) + done + aboutOf(details))
  }
  return found
}

/** Each known card ID in the text becomes a link; tags, links and a card's own ID stay as they are. */
const linkIds = (html: string, known: Map<string, string>) =>
  html.replace(
    /(<a [^>]*>.*?<\/a>|<span class="id">[^<]*<\/span>|<[^>]+>)|\b([A-Z]+-\d+[A-Z]?)\b/gs,
    (found, markup: string | undefined, id: string) =>
      markup || !known.has(id) ? found : `<a class="ref" href="#" data-card="${id}">${id}</a>`,
  )

const archive = (cards: Archived[]) => {
  const rows = cards.map(({ id, title, text }) => {
    const words = escape(`${id} ${title} ${text}`.trim().toLowerCase())
    return `<li data-text="${words}"><a class="ref" href="#" data-card="${escape(id)}">${escape(id)}</a> ${inline(title)}</li>`
  })
  return fold(
    'archive',
    `Archivadas <span class="muted">${cards.length}</span>`,
    `<input id="search" type="search" placeholder="Buscar por ID o texto" aria-label="Buscar en las archivadas"><ul class="archive">${rows.join('')}</ul>`,
    ' class="card" id="archive"',
  )
}

const column = (id: string, name: string, colour: string, cards: string[]) =>
  `<div class="col" id="${id}" style="--c:var(--${colour})"><header><span class="dot"></span>${name} <span class="muted">${cards.length}</span></header>${cards.join('')}<div class="empty"${cards.length ? ' hidden' : ''}>Nada por acá</div></div>`

const number = (href: string, label: string, value: number, under: string, kind = '') =>
  `<a class="number${kind}" href="#${href}"><span>${label}</span><strong>${value}</strong><small>${escape(under)}</small></a>`

const numbers = ({ pending, next, doing, review }: Board) => {
  const count = (kind: string) => pending.filter((task) => task.kind === kind).length
  const waiting = count('Pendiente')
  const verify = count('Verificar')
  const mine = waiting + verify
  const ids = (cards: Card[]) => cards.map(({ id }) => id).join(' · ') || '—'
  const under = `${waiting} pendiente${waiting === 1 ? '' : 's'} · ${verify} por verificar`
  return `<div class="numbers" id="numbers">
${number('pending', 'Te toca a vos', mine, under, mine ? ' you warn' : ' you')}
${number('doing', 'En curso', doing.length, ids(doing))}
${number('review', 'En revisión', review.length, ids(review), review.length >= 3 ? ' bad' : '')}
${number('next', 'Próximas', next.length, ids(next))}
</div>`
}

/** `Phase 2: Compost` is `phase-2`: where its cards are on the page. */
const anchor = (name: string) => (name.split(':')[0] ?? name).toLowerCase().replace(/\s+/g, '-')

/** `Phase 2: Compost` is said `Phase 2`; the one without a number, `Sin fase`. */
const shortName = (name: string) => /^Phase [^:]+/.exec(name)?.[0] ?? 'Sin fase'

/** The line of phases, the goal of the current one and, folded, what closes it. */
const phaseOf = (phases: Phase[], later: Board['later']) => {
  const filled = new Set(later.filter(({ cards }) => cards.length).map(({ name }) => anchor(name)))
  const current = phases.find((phase) => phase.current)
  const steps = phases.map(({ name, current, cards }) => {
    const text = `${inline(name)} · ${cards}`
    if (!current && !filled.has(anchor(name))) return `<span class="step">${text}</span>`
    return `<a class="step${current ? ' current' : ''}" href="#kanban" data-pick="${anchor(name)}">${text}</a>`
  })
  const criteria = current?.criteria.map((text) => `<li>${inline(text)}</li>`).join('')
  return `<div class="line">${steps.join('')}</div>
${current ? `<p class="goal">${inline(current.goal)}</p>` : ''}
${criteria ? fold('criteria', 'Criterios de salida', `<ul>${criteria}</ul>`, '') : ''}`
}

const stages = (current: string, later: Board['later']) => {
  const button = (phase: string, text: string) =>
    `<button type="button" data-stage="${phase}">${escape(text)}</button>`
  const others = later
    .filter(({ cards }) => cards.length)
    .map(({ name }) => button(anchor(name), shortName(name).replace('Phase ', '')))
  const number = current.replace('phase-', '')
  return `<div class="filters" data-current="${current}">Fase ${button('', 'Todas')}${button(current, `${number} · actual`)}${others.join('')}</div>`
}

const waitingTask = ({ kind, text }: { kind: string; text: string }) =>
  fold(
    `pending:${text}`,
    `${tag(kind, kindColour[kind])}<span class="text">${inline(text)}</span>`,
    '',
    ' class="clamp"',
  )

/** Asks every second whether the files changed and, if so, redraws keeping the open folds. */
const follow = (version: string) => `<script>
let version = '${version}'
// A failed answer leaves the page as it is; the next turn tries again.
const ask = async (path) => {
  const response = await fetch(path)
  if (!response.ok) throw new Error(path)
  return response.text()
}
const modal = document.getElementById('modal')
let only = ''
// Empty means every phase; it starts on the current one.
let stage = document.querySelector('[data-current]').dataset.current
const filter = () => {
  const cards = [...document.querySelectorAll('.task')]
  const inStage = (card) => stage === '' || card.dataset.phase === stage
  for (const card of cards) card.hidden = !inStage(card) || (only !== '' && card.dataset.type !== only)
  for (const button of document.querySelectorAll('[data-stage]'))
    button.setAttribute('aria-pressed', button.dataset.stage === stage)
  for (const button of document.querySelectorAll('[data-filter]')) {
    const type = button.dataset.filter
    button.setAttribute('aria-pressed', type === only)
    const count = cards.filter((card) => inStage(card) && card.dataset.type === type).length
    if (type) button.textContent = button.textContent.replace(/[0-9]+$/, count)
  }
  for (const column of document.querySelectorAll('.col')) {
    const shown = column.querySelectorAll('.task:not([hidden])').length
    column.querySelector('header .muted').textContent = String(shown)
    column.querySelector('.empty').hidden = shown > 0
  }
}
filter()
const search = () => {
  const words = document.getElementById('search').value.trim().toLowerCase()
  for (const row of document.querySelectorAll('.archive li')) row.hidden = !row.dataset.text.includes(words)
}
const show = (id) => {
  const sheet = document.getElementById('card-' + id)
  if (!sheet) return modal.close()
  modal.dataset.id = id
  modal.querySelector('.sheet').replaceChildren(sheet.content.cloneNode(true))
  if (!modal.open) modal.showModal()
}
const draw = async () => {
  try {
    if ((await ask('/version')) !== version) {
      const page = new DOMParser().parseFromString(await ask('/'), 'text/html')
      const open = [...document.querySelectorAll('details[open]')].map((fold) => fold.dataset.key)
      for (const fold of page.querySelectorAll('details')) fold.open = open.includes(fold.dataset.key)
      const words = document.getElementById('search').value
      const ci = document.getElementById('ci')
      const mini = document.getElementById('ci-mini')
      const backupCard = document.getElementById('backup')
      for (const part of ['nav', 'main']) document.querySelector(part).replaceWith(page.querySelector(part))
      document.getElementById('ci').replaceWith(ci)
      document.getElementById('ci-mini').replaceWith(mini)
      document.getElementById('backup').replaceWith(backupCard)
      document.getElementById('search').value = words
      search()
      filter()
      if (modal.open) show(modal.dataset.id)
      version = page.body.dataset.version
      document.body.dataset.version = version
    }
    document.body.classList.remove('stopped')
  } catch {
    document.body.classList.add('stopped')
  }
  setTimeout(draw, 1000)
}
setTimeout(draw, 1000)
// The runs have their own question, to this computer: the server decides when GitHub is asked.
const runs = async (path) => {
  try {
    const html = await ask(path)
    const section = document.getElementById('ci')
    const before = new Map([...section.querySelectorAll('details')].map((fold) => [fold.dataset.key, fold.open]))
    section.innerHTML = html
    const mini = section.querySelector('template.mini')
    if (mini) document.getElementById('ci-mini').innerHTML = mini.innerHTML
    for (const fold of section.querySelectorAll('details')) fold.open = before.get(fold.dataset.key) ?? fold.open
  } catch {
    // The warning of a stopped board is enough.
  }
}
const follow = async () => {
  await runs('/ci')
  setTimeout(follow, 5000)
}
runs('/ci?asked').then(() => setTimeout(follow, 5000))
const tick = () => {
  for (const time of document.querySelectorAll('time')) {
    const { up, down } = time.dataset
    const seconds = up === undefined ? Math.max(0, Number(down) - 1) : Number(up) + 1
    time.dataset[up === undefined ? 'down' : 'up'] = seconds
    time.textContent = Math.floor(seconds / 60) + ':' + String(seconds % 60).padStart(2, '0')
  }
  setTimeout(tick, 1000)
}
setTimeout(tick, 1000)
// Only this page knows the token, so no other one can ask for a backup.
const backup = async (button) => {
  if (!confirm('¿Pedir ahora un backup de producción?')) return
  const said = document.querySelector('#backup .said')
  const say = (text, output = '') => {
    said.textContent = text
    if (!output) return
    const pre = document.createElement('pre')
    pre.textContent = output
    said.append(pre)
  }
  button.disabled = true
  say('Pidiendo el backup…')
  try {
    const response = await fetch('/backup', {
      method: 'POST',
      headers: { 'x-board-token': document.body.dataset.token },
    })
    if (response.status === 403) say('⚠️ Recargá la página e intentá de nuevo')
    else if (response.status === 409) say('⚠️ Ya hay uno pidiéndose')
    else {
      const { ok, unknown, output } = await response.json()
      const failed = unknown ? '⚠️ No sé si el pedido llegó: mirá en CI' : '✖ Falló el pedido del backup'
      say(ok ? '✔ Backup pedido: está hecho cuando el run "Backup" quede en verde' : failed, output)
      runs('/ci?asked')
    }
  } catch {
    say('✖ El tablero no contestó: mirá en CI si el backup salió')
  }
  button.disabled = false
}
// On the document, so they still work after a redraw.
document.addEventListener('input', ({ target }) => {
  if (target.id === 'search') search()
})
document.addEventListener('click', (event) => {
  const { target } = event
  if (target.closest('[data-refresh]')) return runs('/ci?asked')
  const asked = target.closest('[data-backup]')
  if (asked) return backup(asked)
  const ref = target.closest('[data-card]')
  if (ref) {
    // Neither moves the page nor folds the card that holds the link.
    event.preventDefault()
    return show(ref.dataset.card)
  }
  // Only the backdrop is the dialog itself: its content fills it.
  if (target === modal) return modal.close()
  // A link to a closed section, or to something inside it, opens it.
  const anchor = target.closest('a[href^="#"]')?.getAttribute('href').slice(1)
  for (let at = anchor && document.getElementById(anchor); at; at = at.parentElement)
    if (at.tagName === 'DETAILS') at.open = true
  const link = target.closest('[data-open]')
  if (link) document.getElementById(link.dataset.open).open = true
  const chosen = target.closest('[data-filter]')
  if (chosen) {
    only = chosen.dataset.filter
    return filter()
  }
  // The buttons and the line of phases pick the same; the line keeps its jump to the Kanban.
  const picked = target.closest('[data-stage], [data-pick]')
  if (picked) {
    stage = picked.dataset.stage ?? picked.dataset.pick
    return filter()
  }
  if (!target.closest('#all')) return
  const cards = [...document.querySelectorAll('details.task:not([hidden])')]
  const open = !cards.every((card) => card.open)
  for (const card of cards) card.open = open
})
</script>`

export function renderBoard(board: Board, version = '', token = '') {
  const { phases, pending, next, doing, review, later, ideas, archived, missing } = board
  const open = next.length + doing.length + review.length
  const known = sheets(board)
  const templates = [...known]
    .map(([id, sheet]) => `<template id="card-${escape(id)}">${sheet}</template>`)
    .join('')
  const current = anchor(phases.find((phase) => phase.current)?.name ?? '')
  const here = (cards: Card[]) => cards.map((card) => task(card, current))
  const elsewhere = later.flatMap(({ name, cards }) =>
    cards.map((card) => task(card, anchor(name), shortName(name))),
  )
  const main = `
<h1>Finance Wolf</h1>
<div class="muted live">Leído de los .md; se actualiza solo</div>
<div class="card warning offline">⚠️ El tablero se cortó: corré <code>npm run board</code> de nuevo</div>
${missing.length ? `<div class="card warning">⚠️ No encontré: ${missing.map(escape).join(' · ')}</div>` : ''}
${numbers(board)}
${section(
  'kanban',
  'Kanban',
  `${phaseOf(phases, later)}
<div class="filters"><button id="all" type="button">Abrir / cerrar todas</button></div>
${stages(current, later)}
${filters([...next, ...doing, ...review, ...later.flatMap(({ cards }) => cards)])}
<div class="cols">
${column('next', 'Próximas', 'muted', [...here(next), ...elsewhere])}
${column('doing', 'En curso', 'amber', here(doing))}
${column('review', 'En revisión', 'violet', here(review))}
</div>`,
)}
${section('pending', 'Tus pendientes', `<div class="card">${pending.map(waitingTask).join('') || '<p class="muted">Nada pendiente</p>'}</div>`)}
${section('ci-section', 'CI', '<div class="card" id="backup"><button type="button" data-backup>💾 Backup ahora</button><div class="said" role="status"></div></div><div class="card" id="ci"><span class="muted">Consultando…</span></div>')}
${section('ideas', 'Ideas', `<div class="card">${ideas.map(({ title, text }) => fold(title, inline(title), `<p class="muted">${inline(text)}</p>`, '')).join('')}</div>`)}
${archive(archived)}
${templates}`
  return `<!doctype html>
<html lang="es-AR">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tablero · Finance Wolf</title>
<style>${style}</style>
<body data-version="${version}" data-token="${token}">
<nav>
<div class="brand"><span class="logo"></span>Tablero</div>
<a href="#numbers">Resumen</a>
<a id="ci-mini" href="#ci-section">CI · consultando…</a>
${current ? `<a href="#kanban" data-pick="${current}">Fase ${current.replace('phase-', '')} · actual</a>` : ''}
<a href="#kanban">Kanban <span>${open}</span></a>
<a href="#pending">Pendientes <span>${pending.length}</span></a>
<a href="#ideas">Ideas <span>${ideas.length}</span></a>
<a href="#archive" data-open="archive">Archivadas <span>${archived.length}</span></a>
</nav>
<main>${linkIds(main, known)}
</main>
<dialog id="modal"><div><form method="dialog"><button aria-label="Cerrar">✕</button></form><div class="sheet"></div></div></dialog>
${version ? follow(version) : ''}
</body>
</html>
`
}

/** The board as the files are now, and a mark that changes with them. */
function page(root: string, token: string) {
  const read = (path: string) => readFileSync(join(root, path), 'utf8')
  const board = readBoard({
    roadmap: read('docs/ROADMAP.md'),
    kanban: read('KANBAN.md'),
    ideas: read('docs/ideas.md'),
    handoff: read('CLAUDE_HANDOFF.md'),
    archive: read('docs/archive/kanban-2026.md'),
  })
  const version = createHash('sha1').update(JSON.stringify(board)).digest('hex')
  return { version, html: renderBoard(board, version, token) }
}

export const createBoardServer = (
  root: string,
  ci = watchGitCi(root),
  backup = createBackup(root),
) => {
  const token = randomBytes(16).toString('hex')
  return createServer((request, response) => {
    // Another site's name pointing here must not read the files.
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(request.headers.host ?? '')) {
      response.writeHead(403).end()
      return
    }
    if (request.url === '/backup') {
      if (request.method !== 'POST') {
        response.writeHead(405).end()
        return
      }
      // A page of another site, or of another port here, sends its own origin and cannot read the token.
      if (
        request.headers.origin !== `http://${request.headers.host}` ||
        request.headers['x-board-token'] !== token
      ) {
        response.writeHead(403).end()
        return
      }
      const asked = backup()
      if (!asked) {
        response.writeHead(409).end()
        return
      }
      void asked.then((result) => {
        response.writeHead(200, { 'content-type': 'application/json', 'cache-control': 'no-store' })
        response.end(JSON.stringify(result))
      })
      return
    }
    if (request.url === '/ci' || request.url === '/ci?asked') {
      void ci(request.url.endsWith('asked')).then((view) => {
        response.writeHead(200, {
          'content-type': 'text/html; charset=utf-8',
          'cache-control': 'no-store',
        })
        response.end(renderCi(view))
      })
      return
    }
    try {
      const { version, html } = page(root, token)
      const asked = request.url === '/version'
      response.writeHead(200, {
        'content-type': `text/${asked ? 'plain' : 'html'}; charset=utf-8`,
        'cache-control': 'no-store',
        // Nobody can show the board inside their page to get the button clicked.
        'x-frame-options': 'DENY',
        'content-security-policy': "frame-ancestors 'none'",
      })
      response.end(asked ? version : html)
    } catch (error) {
      // A file can be missing for a moment, while it is saved or Git switches branch.
      response.writeHead(500).end(String(error))
    }
  })
}

if (import.meta.url === pathToFileURL(process.argv[1] ?? '').href) {
  const root = fileURLToPath(new URL('../', import.meta.url))
  const port = 4400
  const url = `http://localhost:${port}`
  const open = () => process.platform === 'darwin' && spawnSync('open', [url]).status === 0
  createBoardServer(root)
    .on('error', (error: NodeJS.ErrnoException) => {
      if (error.code !== 'EADDRINUSE') throw error
      console.log(`El puerto ${port} está ocupado; si es el tablero, ya está en ${url}`)
      open()
    })
    .listen(port, '127.0.0.1', () => {
      console.log(`Tablero en ${url} (se actualiza solo; Ctrl+C para cerrarlo)`)
      if (!open()) console.log('Abrilo en el navegador.')
    })
}
