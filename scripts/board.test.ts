import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { request, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
import { Window } from 'happy-dom'
import { afterAll, beforeAll, describe, expect, it } from 'vitest'
import { createBoardServer, readBoard, renderBoard, type Sources } from './board.ts'

const sources: Sources = {
  roadmap: `# Roadmap

## Phase 1: Garden (current)

**Goal:** everyone knows
what to water.

**Exit criteria**

- Both see the same
  calendar.
- Nobody forgets a plant.

**Done:** HU-001.

## Phase 2: Compost
`,
  kanban: `# Kanban

## Rules

- A card has an ID.

## In Progress

- **HU-011 (S) List of plants**
  - Acceptance: listed.

## Review

## Phase 1: Garden (current), in order

### Part A

- **HU-012 (M) Watering calendar** (mockup first)

## Phase 2: Compost

**Before starting, ask the owner:** which beds
share water.

- **HU-020 (L) Compost bin**

## No phase yet

- **HU-030 (S) Rain note**

## To verify

- Tomato list.
`,
  ideas: `# Ideas

Rule: not a bullet.

- Frost alert (2027-01-01): warn at night.
  Only in winter.
- Harvest log: what and when.
`,
  handoff: `# Handoff

## Now
- Phase 1.
- **Pending:** try the reminder.
`,
  archive: `# Archive

# Finished since yesterday

- **HU-009** Hose \`holder\` (after HU-005)
  - Acceptance: it hangs
    by the door.
- **No card** A tidy shed.

# Board as of before

## Backlog

- **HU-099** Never built

## Done

- **HU-005 — Seed box** → labelled
  by month.

# Delivery plan as of before

### Sheds

- **HU-098** Planned only
`,
}

describe('readBoard', () => {
  const board = readBoard(sources)

  it('reads every phase, with the goal, the open cards and the exit criteria', () => {
    expect(board.phases).toEqual([
      {
        name: 'Phase 1: Garden',
        goal: 'everyone knows what to water.',
        criteria: ['Both see the same calendar.', 'Nobody forgets a plant.'],
        current: true,
        cards: 1,
      },
      { name: 'Phase 2: Compost', goal: '', criteria: [], current: false, cards: 1 },
      { name: 'No phase yet', goal: '', criteria: [], current: false, cards: 1 },
    ])
  })

  it('reads what the owner has pending', () => {
    expect(board.pending).toEqual([
      { kind: 'Pendiente', text: 'try the reminder.' },
      { kind: 'Verificar', text: 'Tomato list.' },
      { kind: 'Phase 2', text: 'which beds share water.' },
    ])
  })

  it('puts the cards in their columns and the other phases apart', () => {
    expect(board.next).toEqual([
      { id: 'HU-012', size: 'M', title: 'Watering calendar', details: [] },
    ])
    expect(board.doing).toEqual([
      { id: 'HU-011', size: 'S', title: 'List of plants', details: ['Acceptance: listed.'] },
    ])
    expect(board.review).toEqual([])
    expect(board.later.map(({ name, cards }) => [name, cards.map(({ id }) => id)])).toEqual([
      ['Phase 2: Compost', ['HU-020']],
      ['No phase yet', ['HU-030']],
    ])
  })

  it('reads each idea with a short title', () => {
    expect(board.ideas).toEqual([
      { title: 'Frost alert', text: 'Frost alert (2027-01-01): warn at night. Only in winter.' },
      { title: 'Harvest log', text: 'Harvest log: what and when.' },
    ])
  })

  it('reads a card whose title wraps', () => {
    const kanban = sources.kanban.replace('Watering calendar', 'Watering\ncalendar')
    expect(readBoard({ ...sources, kanban }).next[0]?.title).toBe('Watering calendar')
  })

  it('reads the sub-bullets of each card, wrapped lines included', () => {
    const kanban = sources.kanban.replace(
      '  - Acceptance: listed.\n',
      '  - Why: to water\n    them all.\n\n  - Acceptance: listed.\n\nA note.\n  - Not of the card.\n',
    )
    expect(readBoard({ ...sources, kanban }).doing[0]?.details).toEqual([
      'Why: to water them all.',
      'Acceptance: listed.',
    ])
  })

  it('names the sections it cannot find', () => {
    const empty = readBoard({ roadmap: '', kanban: '', ideas: '', handoff: '', archive: '' })
    expect(empty.missing).toEqual([
      'docs/ROADMAP.md: current phase',
      'KANBAN.md: In Progress',
      'KANBAN.md: Review',
      'KANBAN.md: To verify',
      'KANBAN.md: current phase',
      'CLAUDE_HANDOFF.md: Now',
    ])
    expect(board.missing).toEqual([])
  })
})

describe('renderBoard', () => {
  it('shows the text of the files without letting it become markup', () => {
    const page = renderBoard(
      readBoard({ ...sources, ideas: '- <script> with `a<b` and **bold**\n' }),
    )
    expect(page).not.toContain('<script>')
    expect(page).toContain('<code>a&lt;b</code>')
    expect(page).toContain('<b>bold</b>')
  })

  const withKanban = (from: string, to: string) =>
    renderBoard(readBoard({ ...sources, kanban: sources.kanban.replace(from, to) }))

  it('makes the whole card open its description, in the columns and in the other phases', () => {
    const page = withKanban(
      '- **HU-020 (L) Compost bin**\n',
      '- **HU-020 (L) Compost bin**\n  - Why: `a<b`.\n',
    )
    expect(page).toMatch(
      /<details class="task" data-phase="phase-1" data-key="card:HU-011"><summary><small><span>.*?<span class="id">HU-011.*?<\/small>List of plants<span class="holds">/,
    )
    expect(page).toContain(
      '<div class="part why"><h4>💡 Why</h4><ul><li><code>a&lt;b</code>.</li></ul></div>',
    )
  })

  it('labels the description and cuts it into short bullets', () => {
    const page = withKanban(
      '  - Acceptance: listed.\n',
      '  - Acceptance: listed; sorted (by bed; by name). Shows `a; b`.\n  - Acceptance: printed.\n  - Out of scope: photos.\n  - A loose note.\n',
    )
    expect(page).toContain(
      '<div class="part acceptance"><h4>✅ Acceptance</h4><ul><li>listed</li><li>sorted (by bed; by name).</li><li>Shows <code>a; b</code>.</li><li>printed.</li></ul></div>' +
        '<div class="part scope"><h4>🚫 Out of scope</h4><ul><li>photos.</li></ul></div>' +
        '<div class="part"><ul><li>A loose note.</li></ul></div>',
    )
  })

  it('says on a closed card what its description holds', () => {
    const page = renderBoard(readBoard(sources))
    expect(page).toContain(
      'List of plants<span class="holds"><span class="acceptance">✅ 1</span></span></summary>',
    )
  })

  it('shows a card without a description as just its title', () => {
    const page = renderBoard(readBoard(sources))
    expect(page).toContain('</small>Watering calendar</div>')
    expect(page).not.toContain('data-key="card:HU-012"')
  })

  it('puts numbers, Kanban, pending tasks, CI and ideas in that order', () => {
    const page = renderBoard(readBoard(sources))
    const places = ['numbers', 'kanban', 'pending', 'ci-section', 'ideas'].map((id) =>
      page.indexOf(`id="${id}"`),
    )
    expect(places).not.toContain(-1)
    expect(places).toEqual([...places].sort((a, b) => a - b))
  })

  it('counts what waits for the owner, without the questions of later phases', () => {
    const page = renderBoard(readBoard(sources))
    expect(page).toContain(
      '<a class="number you warn" href="#pending"><span>Te toca a vos</span><strong>2</strong><small>1 pendiente · 1 por verificar</small></a>',
    )
    expect(page).toContain(
      '<a class="number" href="#doing"><span>En curso</span><strong>1</strong><small>HU-011</small></a>',
    )
    expect(page).toContain('<a class="number" href="#review">')
    expect(page).toContain('<a class="number" href="#next">')
  })

  it('turns the review number red at three cards', () => {
    const cards = [1, 2, 3].map((n) => `- **HU-04${n} (S) Card**`).join('\n')
    const page = withKanban('## Review\n', `## Review\n\n${cards}\n`)
    expect(page).toContain('<a class="number bad" href="#review">')
  })

  it('filters the one Kanban by each phase with cards, and links the current one aside', () => {
    const page = renderBoard(readBoard(sources))
    expect(page).toContain('<a href="#kanban" data-pick="phase-1">Fase 1 · actual</a>')
    expect(page).toContain('<a class="step current" href="#kanban" data-pick="phase-1">')
    expect(page).toContain('data-stage="phase-1">1 · actual</button>')
    expect(page).toContain('data-stage="phase-2">2</button>')
    expect(page).toContain('data-stage="no-phase-yet">Sin fase</button>')
    expect(page).toContain('<a id="ci-mini" href="#ci-section">')
  })

  it('does not cut a point at an abbreviation', () => {
    const page = withKanban('Acceptance: listed.', 'Acceptance: by bed, e.g. `A1`, vs. Name order.')
    expect(page).toContain('<li>by bed, e.g. <code>A1</code>, vs. Name order.</li>')
  })

  it('folds the exit criteria and each pending task', () => {
    const page = renderBoard(readBoard(sources))
    expect(page).toContain('data-key="criteria"><summary>Criterios de salida</summary>')
    expect(page).toContain('<details class="clamp" data-key="pending:try the reminder.">')
    expect(page).not.toContain('○')
  })

  it('warns about a missing section', () => {
    const page = renderBoard(readBoard({ ...sources, handoff: '' }))
    expect(page).toContain('CLAUDE_HANDOFF.md: Now')
  })
})

describe('archived cards and card links', () => {
  const board = readBoard(sources)
  const page = renderBoard(board)

  it('reads the finished cards, in both formats, and no unfinished list', () => {
    expect(board.archived).toEqual([
      {
        id: 'HU-009',
        title: 'Hose `holder` (after HU-005)',
        text: '',
        details: ['Acceptance: it hangs by the door.'],
      },
      { id: 'HU-005', title: 'Seed box', text: 'labelled by month.', details: [] },
    ])
  })

  it('folds them at the end, with a search box', () => {
    expect(page.indexOf('id="archive"')).toBeGreaterThan(page.indexOf('id="ideas"'))
    expect(page).toContain('<summary>Archivadas <span class="muted">2</span></summary>')
    expect(page).toContain('<input id="search" type="search"')
    expect(page).toContain('data-text="hu-005 seed box labelled by month."')
  })

  it('turns each known card ID into a link, also inside code', () => {
    const linked = renderBoard(
      readBoard({ ...sources, ideas: '- After `HU-012` and HU-005, not HU-777.\n' }),
    )
    expect(linked).toContain('<code><a class="ref" href="#" data-card="HU-012">HU-012</a></code>')
    expect(linked).toContain(
      'and <a class="ref" href="#" data-card="HU-005">HU-005</a>, not HU-777.',
    )
  })

  it('has the content of each card ready for the modal', () => {
    expect(page).toMatch(/<template id="card-HU-011">.*?En curso.*?List of plants.*?listed\./)
    expect(page).toMatch(/<template id="card-HU-005">.*?Archivada.*?Seed box.*?labelled by month\./)
    expect(page).toContain('<dialog id="modal">')
  })

  it('shows the criteria of an archived card in the modal', () => {
    expect(page).toMatch(/<template id="card-HU-009">.*?✅ Acceptance.*?it hangs by the door\./)
  })

  it('links nothing inside a link, an attribute or the ID of the card itself', () => {
    expect(page).toContain('<small>HU-011</small></a>')
    expect(page).toContain('<span class="id">HU-011</span>')
    expect(page).not.toMatch(/="[^"]*<a class="ref"/)
  })
})

describe('card type and summary', () => {
  const kanban = sources.kanban.replace(
    '  - Acceptance: listed.\n',
    '  - Type: Tools\n  - Summary: Know what to\n    water.\n  - Acceptance: listed.\n',
  )
  const board = readBoard({ ...sources, kanban })
  const page = renderBoard(board)

  it('reads them apart from the description', () => {
    expect(board.doing[0]).toMatchObject({
      type: 'Tools',
      summary: 'Know what to water.',
      details: ['Acceptance: listed.'],
    })
  })

  it('shows them on the closed card', () => {
    expect(page).toMatch(
      /<details class="task" data-type="Tools" data-phase="phase-1" data-key="card:HU-011">/,
    )
    expect(page).toContain('<span class="kind" style="--c:var(--amber)">🔧 Tools</span>')
    expect(page).toContain('<span class="gist">💬 Know what to water.</span>')
  })

  it('offers to filter the Kanban by each type', () => {
    expect(page).toContain('<button type="button" data-filter="">Todas</button>')
    for (const type of ['App', 'Tools', 'Security', 'Docs']) {
      expect(page).toContain(`data-filter="${type}"`)
    }
    expect(page).toContain('data-filter="Tools">🔧 Tools 1</button>')
  })
})

describe('the Kanban filters in the browser', () => {
  const kanban = sources.kanban
    .replace('  - Acceptance: listed.\n', '  - Type: App\n')
    .replace('- **HU-020 (L) Compost bin**\n', '- **HU-020 (L) Compost bin**\n  - Type: Tools\n')

  const open = () => {
    const [markup = '', code = ''] = renderBoard(readBoard({ ...sources, kanban }), 'v').split(
      /<script>|<\/script>/,
    )
    const { document } = new Window()
    document.write(markup)
    // The page's own script, without its once a second question.
    new Function('document', 'setTimeout', code)(document, () => 0)
    const one = (selector: string) =>
      document.querySelector(selector) as unknown as HTMLDetailsElement
    const click = (selector: string) => one(selector).click()
    return {
      one,
      choose: (type: string) => click(`[data-filter="${type}"]`),
      stage: (phase: string) => click(`[data-stage="${phase}"]`),
      visible: () =>
        [...document.querySelectorAll('.task:not([hidden])')].map(
          (card) => card.querySelector('.id')?.textContent,
        ),
    }
  }

  it('starts on the current phase', () => {
    expect(open().visible()).toEqual(['HU-012', 'HU-011'])
  })

  it('shows every phase together, each card of another one saying which', () => {
    const { one, stage, visible } = open()
    stage('')
    expect(visible()).toEqual(['HU-012', 'HU-020', 'HU-030', 'HU-011'])
    expect(one('#next header .muted').textContent).toBe('3')
    expect(one('#next [data-phase="phase-2"] .stage').textContent).toBe('Phase 2')
  })

  it('combines phase and type, and counts what shows', () => {
    const { one, stage, choose, visible } = open()
    stage('phase-2')
    choose('Tools')
    expect(visible()).toEqual(['HU-020'])
    expect(one('#doing header .muted').textContent).toBe('0')
    expect(one('#doing .empty').hidden).toBe(false)
    expect(one('[data-filter="Tools"]').textContent).toBe('🔧 Tools 1')
    expect(one('[data-filter="App"]').textContent).toBe('📱 App 0')
  })
})

describe('createBoardServer', () => {
  const root = mkdtempSync(join(tmpdir(), 'board-'))
  const write = (path: string, text: string) => writeFileSync(join(root, path), text)
  let server: Server
  let asked = 0

  beforeAll(async () => {
    mkdirSync(join(root, 'docs/archive'), { recursive: true })
    write('docs/archive/kanban-2026.md', sources.archive)
    write('docs/ROADMAP.md', sources.roadmap)
    write('docs/ideas.md', sources.ideas)
    write('KANBAN.md', sources.kanban)
    write('CLAUDE_HANDOFF.md', sources.handoff)
    server = createBoardServer(
      root,
      () => Promise.resolve({ report: undefined, error: undefined }),
      () => {
        asked++
        return Promise.resolve({ ok: true, output: 'requested' })
      },
    )
    await new Promise<void>((done) => server.listen(0, '127.0.0.1', done))
  })

  afterAll(() => {
    server.close()
    rmSync(root, { recursive: true })
  })

  const get = (path: string, host?: string) =>
    new Promise<{ status: number | undefined; body: string }>((done, fail) => {
      const { port } = server.address() as AddressInfo
      const headers = host ? { host } : {}
      request({ host: '127.0.0.1', port, path, headers }, (response) => {
        let body = ''
        response.on('data', (chunk) => (body += String(chunk)))
        response.on('end', () => done({ status: response.statusCode, body }))
      })
        .on('error', fail)
        .end()
    })

  it('reads the files again on each visit, and says when they changed', async () => {
    const before = (await get('/version')).body
    expect((await get('/version')).body).toBe(before)
    write('docs/ideas.md', '- Bird net: over the berries.\n')
    expect((await get('/version')).body).not.toBe(before)
    expect((await get('/')).body).toContain('Bird net')
  })

  it('answers the runs apart from the files', async () => {
    const { body, status } = await get('/ci')
    expect(status).toBe(200)
    expect(body).toContain('data-refresh')
  })

  it('answers only to this computer by name', async () => {
    expect((await get('/', 'example.com')).status).toBe(403)
  })

  const ask = async (headers: Record<string, string> = {}, method = 'POST') => {
    const { port } = server.address() as AddressInfo
    const own = `127.0.0.1:${port}`
    const token = /data-token="([0-9a-f]+)"/.exec((await get('/')).body)?.[1] ?? ''
    return new Promise<{ status: number | undefined; body: string }>((done, fail) => {
      const sent = { origin: `http://${own}`, 'x-board-token': token, ...headers }
      request({ host: '127.0.0.1', port, path: '/backup', method, headers: sent }, (response) => {
        let body = ''
        response.on('data', (chunk) => (body += String(chunk)))
        response.on('end', () => done({ status: response.statusCode, body }))
      })
        .on('error', fail)
        .end()
    })
  }

  it('runs the backup asked from its own page', async () => {
    asked = 0
    const { status, body } = await ask()

    expect(status).toBe(200)
    expect(JSON.parse(body)).toEqual({ ok: true, output: 'requested' })
    expect(asked).toBe(1)
  })

  it.each([
    ['another site', { origin: 'https://example.com' }],
    ['another local port', { origin: 'http://127.0.0.1:5173' }],
    ['no origin', { origin: '' }],
    ['a wrong token', { 'x-board-token': 'guess' }],
    ['no token', { 'x-board-token': '' }],
    ['another name for this computer', { host: 'example.com' }],
  ])('refuses a backup asked with %s', async (_, headers) => {
    asked = 0

    expect((await ask(headers)).status).toBe(403)
    expect(asked).toBe(0)
  })

  it('runs no backup for a visit to its address', async () => {
    asked = 0

    expect((await ask({}, 'GET')).status).toBe(405)
    expect(asked).toBe(0)
  })

  it('cannot be put inside another page', async () => {
    const { port } = server.address() as AddressInfo
    const { headers } = await fetch(`http://127.0.0.1:${port}/`)

    expect(headers.get('x-frame-options')).toBe('DENY')
    expect(headers.get('content-security-policy')).toBe("frame-ancestors 'none'")
  })
})

describe('the backup button in the browser', () => {
  const open = (answer: boolean, reply: { status: number; body: unknown }) => {
    const [markup = '', code = ''] = renderBoard(readBoard(sources), 'v', 'secret').split(
      /<script>|<\/script>/,
    )
    const { document } = new Window()
    document.write(markup)
    const calls: [string, RequestInit | undefined][] = []
    const fetched = (path: string, init?: RequestInit) => {
      if (path !== '/backup') return Promise.reject(new Error(path))
      calls.push([path, init])
      return Promise.resolve({
        ok: reply.status === 200,
        status: reply.status,
        json: () => Promise.resolve(reply.body),
      })
    }
    new Function('document', 'setTimeout', 'confirm', 'fetch', code)(
      document,
      () => 0,
      () => answer,
      fetched,
    )
    const one = (selector: string) =>
      document.querySelector(selector) as unknown as HTMLButtonElement
    const press = async () => {
      one('[data-backup]').click()
      await new Promise((done) => setImmediate(done))
    }
    return {
      calls,
      press,
      said: () => one('#backup').textContent,
      button: () => one('[data-backup]'),
    }
  }

  it('asks first, and does nothing on no', async () => {
    const page = open(false, { status: 200, body: {} })
    await page.press()

    expect(page.calls).toEqual([])
  })

  it.each([
    [200, { ok: true, output: 'requested' }, 'Backup pedido'],
    [200, { ok: false, output: 'Stopped at: Push' }, 'Falló'],
    [200, { ok: false, unknown: true, output: 'Push' }, 'No sé si'],
    [403, undefined, 'Recargá'],
    [409, undefined, 'Ya hay uno'],
  ])('says how it ended with %s %o', async (status, body, text) => {
    const page = open(true, { status, body })
    await page.press()

    expect(page.calls).toEqual([
      ['/backup', { method: 'POST', headers: { 'x-board-token': 'secret' } }],
    ])
    expect(page.said()).toContain(text)
    if (body) expect(page.said()).toContain(body.output)
    expect(page.button().disabled).toBe(false)
  })
})
