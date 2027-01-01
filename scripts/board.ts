// `npm run board`: the phase, the pending tasks, the Kanban and the ideas on one page, read from the
// .md files, which stay the only source and are never written. It keeps running, and the open page
// follows their changes.
import { spawnSync } from 'node:child_process'
import { createHash } from 'node:crypto'
import { readFileSync } from 'node:fs'
import { createServer } from 'node:http'
import { join } from 'node:path'
import { fileURLToPath, pathToFileURL } from 'node:url'

export type Sources = { roadmap: string; kanban: string; ideas: string; handoff: string }
export type Card = { id: string; size: string; title: string; details: string[] }
export type Board = {
  phase: { name: string; goal: string; criteria: string[] } | undefined
  pending: { kind: string; text: string }[]
  next: Card[]
  doing: Card[]
  review: Card[]
  later: { name: string; cards: Card[] }[]
  ideas: { title: string; text: string }[]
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

/** The cards of a section, each with the bullets indented under it. */
const cardsOf = (body = ''): Card[] =>
  [...body.matchAll(/^- \*\*(\S+) \((S|M|L)\) ([^*]+)\*\*.*((?:\n(?:[ \t]+.*)?)*)/gm)].map(
    ([, id = '', size = '', title = '', under = '']) => ({
      id,
      size,
      title: oneLine(title),
      details: bulletsOf(under.replace(/^ {2}/gm, '')),
    }),
  )

/** The paragraph that starts with this label, without it. */
const after = (body: string, label: string) => {
  const at = body.indexOf(label)
  return at < 0 ? '' : oneLine(body.slice(at + label.length).split(/\n\s*\n/)[0] ?? '')
}

export function readBoard({ roadmap, kanban, ideas, handoff }: Sources): Board {
  const missing: string[] = []
  const find = (sections: Section[], name: string, label: string) => {
    const found = sections.find((section) => section.name.startsWith(name))
    if (!found) missing.push(label)
    return found?.body ?? ''
  }

  const current = sectionsOf(roadmap).find(({ name }) => name.includes('(current)'))
  if (!current) missing.push('docs/ROADMAP.md: current phase')
  const criteria = current?.body.split('**Exit criteria**')[1]?.split(/^\*\*/m)[0] ?? ''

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

  return {
    phase: current && {
      name: current.name.replace(' (current)', ''),
      goal: after(current.body, '**Goal:**'),
      criteria: bulletsOf(criteria),
    },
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
    later: other.map(({ name, body }) => ({ name, cards: cardsOf(body) })),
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
:root{color-scheme:dark;--bg:#08090b;--panel:#101216;--raised:#171a20;--line:#ffffff14;--text:#edeef0;--muted:#8b909c;--accent:#2dd4a7;--violet:#8b7cf6;--amber:#f5b544;--blue:#5aa2ff}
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
.bento{display:grid;grid-template-columns:1fr 1fr;gap:14px;margin-top:22px;align-items:start}
.card{background:var(--panel);border:1px solid var(--line);border-radius:16px;padding:20px}
.hero{background:radial-gradient(500px 220px at 0 0,#2dd4a722,transparent),var(--panel)}
.row{display:flex;gap:10px;align-items:flex-start;padding:10px 0;border-top:1px solid var(--line)}
.tag{font-size:11px;font-weight:600;padding:1px 8px;border-radius:99px;border:1px solid var(--line);white-space:nowrap;color:var(--c,var(--muted))}
.cols{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));gap:14px}
.col{background:#ffffff05;border-radius:14px;padding:10px}
.col header{display:flex;gap:8px;align-items:center;padding:4px 6px;font-weight:600}
.dot{width:9px;height:9px;border-radius:50%;background:var(--c);box-shadow:0 0 10px var(--c)}
.task{background:var(--raised);border:1px solid var(--line);border-radius:10px;padding:12px;margin-top:8px}
.task small{display:flex;justify-content:space-between;color:var(--muted);font:11px ui-monospace,monospace;margin-bottom:6px}
.task .about{margin:0;padding:0;border:0}.task summary{font-weight:400}.task p{margin:8px 0 0;color:var(--muted);overflow-wrap:anywhere}
.empty{border:1px dashed var(--line);border-radius:10px;padding:18px;margin-top:8px;text-align:center;color:var(--muted)}
details{margin-bottom:8px}summary{cursor:pointer;font-weight:600}details details{margin:0;padding:8px 0;border-top:1px solid var(--line)}details details summary{font-weight:400}
.warning{border-color:var(--amber);margin-top:16px}
.offline{display:none}.stopped .offline{display:block}.stopped .live{display:none}
@media (max-width:800px){body{display:block}nav{display:none}.bento,.cols{grid-template-columns:1fr}main{padding:18px}}
`

const sizeColour: Record<string, string> = { S: 'accent', M: 'amber', L: 'violet' }
const kindColour: Record<string, string> = { Pendiente: 'amber', Verificar: 'blue' }

const tag = (text: string, colour = 'violet') =>
  `<span class="tag" style="--c:var(--${colour})">${escape(text)}</span>`

const fold = (key: string, title: string, body: string, kind = ' class="card"') =>
  `<details${kind} data-key="${escape(key)}"><summary>${title}</summary>${body}</details>`

const task = ({ id, size, title, details }: Card) => {
  const text = details.map((detail) => `<p>${inline(detail)}</p>`).join('')
  const about = text ? fold(`card:${id}`, inline(title), text, ' class="about"') : inline(title)
  return `<div class="task"><small>${escape(id)}${tag(size, sizeColour[size])}</small>${about}</div>`
}

const column = (name: string, colour: string, cards: Card[]) =>
  `<div class="col"><header style="--c:var(--${colour})"><span class="dot"></span>${name} <span class="muted">${cards.length}</span></header>${
    cards.map(task).join('') || '<div class="empty">Nada por acá</div>'
  }</div>`

/** Asks every second whether the files changed and, if so, redraws keeping the open folds. */
const follow = (version: string) => `<script>
let version = '${version}'
// A failed answer leaves the page as it is; the next turn tries again.
const ask = async (path) => {
  const response = await fetch(path)
  if (!response.ok) throw new Error(path)
  return response.text()
}
const draw = async () => {
  try {
    if ((await ask('/version')) !== version) {
      const page = new DOMParser().parseFromString(await ask('/'), 'text/html')
      const open = [...document.querySelectorAll('details[open]')].map((fold) => fold.dataset.key)
      for (const fold of page.querySelectorAll('details')) fold.open = open.includes(fold.dataset.key)
      for (const part of ['nav', 'main']) document.querySelector(part).replaceWith(page.querySelector(part))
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
</script>`

export function renderBoard(
  { phase, pending, next, doing, review, later, ideas, missing }: Board,
  version = '',
) {
  const open = next.length + doing.length + review.length
  return `<!doctype html>
<html lang="es-AR">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Tablero · Finance Wolf</title>
<style>${style}</style>
<body data-version="${version}">
<nav>
<div class="brand"><span class="logo"></span>Tablero</div>
<a href="#phase">Resumen</a>
<a href="#pending">Pendientes <span>${pending.length}</span></a>
<a href="#kanban">Kanban <span>${open}</span></a>
<a href="#ideas">Ideas <span>${ideas.length}</span></a>
</nav>
<main>
<h1>Finance Wolf</h1>
<div class="muted live">Leído de los .md; se actualiza solo</div>
<div class="card warning offline">⚠️ El tablero se cortó: corré <code>npm run board</code> de nuevo</div>
${missing.length ? `<div class="card warning">⚠️ No encontré: ${missing.map(escape).join(' · ')}</div>` : ''}
<div class="bento">
<section class="card hero" id="phase">
${tag('Fase actual', 'accent')}
${
  phase
    ? `<h3>${inline(phase.name)}</h3><div class="muted">${inline(phase.goal)}</div><h2>Para cerrarla</h2>${phase.criteria.map((text) => `<div class="row">○ <span>${inline(text)}</span></div>`).join('')}`
    : '<p>Sin fase actual</p>'
}
</section>
<section class="card" id="pending">
<strong>Tus pendientes</strong>
${pending.map(({ kind, text }) => `<div class="row">${tag(kind, kindColour[kind])}<span>${inline(text)}</span></div>`).join('') || '<p class="muted">Nada pendiente</p>'}
</section>
</div>
<h2 id="kanban">Kanban</h2>
<div class="cols">
${column('Próximas', 'muted', next)}
${column('En curso', 'amber', doing)}
${column('En revisión', 'violet', review)}
</div>
<h2>Otras fases</h2>
${later.map(({ name, cards }) => fold(name, `${inline(name)} <span class="muted">${cards.length}</span>`, cards.map(task).join(''))).join('')}
<h2 id="ideas">Ideas</h2>
<div class="card">${ideas.map(({ title, text }) => fold(title, inline(title), `<p class="muted">${inline(text)}</p>`, '')).join('')}</div>
</main>
${version ? follow(version) : ''}
</body>
</html>
`
}

/** The board as the files are now, and a mark that changes with them. */
function page(root: string) {
  const read = (path: string) => readFileSync(join(root, path), 'utf8')
  const board = readBoard({
    roadmap: read('docs/ROADMAP.md'),
    kanban: read('KANBAN.md'),
    ideas: read('docs/ideas.md'),
    handoff: read('CLAUDE_HANDOFF.md'),
  })
  const version = createHash('sha1').update(JSON.stringify(board)).digest('hex')
  return { version, html: renderBoard(board, version) }
}

export const createBoardServer = (root: string) =>
  createServer((request, response) => {
    // Another site's name pointing here must not read the files.
    if (!/^(localhost|127\.0\.0\.1)(:\d+)?$/.test(request.headers.host ?? '')) {
      response.writeHead(403).end()
      return
    }
    try {
      const { version, html } = page(root)
      const asked = request.url === '/version'
      response.writeHead(200, {
        'content-type': `text/${asked ? 'plain' : 'html'}; charset=utf-8`,
        'cache-control': 'no-store',
      })
      response.end(asked ? version : html)
    } catch (error) {
      // A file can be missing for a moment, while it is saved or Git switches branch.
      response.writeHead(500).end(String(error))
    }
  })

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
