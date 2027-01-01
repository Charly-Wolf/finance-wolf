import { mkdirSync, mkdtempSync, rmSync, writeFileSync } from 'node:fs'
import { request, type Server } from 'node:http'
import type { AddressInfo } from 'node:net'
import { tmpdir } from 'node:os'
import { join } from 'node:path'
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
}

describe('readBoard', () => {
  const board = readBoard(sources)

  it('reads the current phase, its goal and its exit criteria', () => {
    expect(board.phase).toEqual({
      name: 'Phase 1: Garden',
      goal: 'everyone knows what to water.',
      criteria: ['Both see the same calendar.', 'Nobody forgets a plant.'],
    })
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
    const empty = readBoard({ roadmap: '', kanban: '', ideas: '', handoff: '' })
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

  it('folds the description of a card, in the columns and in the other phases', () => {
    const kanban = sources.kanban.replace(
      '- **HU-020 (L) Compost bin**\n',
      '- **HU-020 (L) Compost bin**\n  - Why: `a<b`.\n',
    )
    const page = renderBoard(readBoard({ ...sources, kanban }))
    expect(page).toContain(
      '<details class="about" data-key="card:HU-011"><summary>List of plants</summary><p>Acceptance: listed.</p></details>',
    )
    expect(page).toContain(
      '<details class="about" data-key="card:HU-020"><summary>Compost bin</summary><p>Why: <code>a&lt;b</code>.</p></details>',
    )
  })

  it('shows a card without a description as just its title', () => {
    const page = renderBoard(readBoard(sources))
    expect(page).toContain('</small>Watering calendar</div>')
    expect(page).not.toContain('data-key="card:HU-012"')
  })

  it('warns about a missing section', () => {
    const page = renderBoard(readBoard({ ...sources, handoff: '' }))
    expect(page).toContain('CLAUDE_HANDOFF.md: Now')
  })
})

describe('createBoardServer', () => {
  const root = mkdtempSync(join(tmpdir(), 'board-'))
  const write = (path: string, text: string) => writeFileSync(join(root, path), text)
  let server: Server

  beforeAll(async () => {
    mkdirSync(join(root, 'docs'))
    write('docs/ROADMAP.md', sources.roadmap)
    write('docs/ideas.md', sources.ideas)
    write('KANBAN.md', sources.kanban)
    write('CLAUDE_HANDOFF.md', sources.handoff)
    server = createBoardServer(root)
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

  it('answers only to this computer by name', async () => {
    expect((await get('/', 'example.com')).status).toBe(403)
  })
})
