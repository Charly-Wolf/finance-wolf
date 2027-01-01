import { describe, expect, it } from 'vitest'
import { readBoard, renderBoard, type Sources } from './board.ts'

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
    expect(board.next).toEqual([{ id: 'HU-012', size: 'M', title: 'Watering calendar' }])
    expect(board.doing).toEqual([{ id: 'HU-011', size: 'S', title: 'List of plants' }])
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

  it('warns about a missing section', () => {
    const page = renderBoard(readBoard({ ...sources, handoff: '' }))
    expect(page).toContain('CLAUDE_HANDOFF.md: Now')
  })
})
