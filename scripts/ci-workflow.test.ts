import { readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const workflow = readFileSync(new URL('../.github/workflows/ci.yml', import.meta.url), 'utf8')
const [beforeDeploy = '', deploy = ''] = workflow.split(/^ {2}deploy:$/m)

describe('CI workflow', () => {
  it('lets a running workflow finish', () => {
    expect(workflow).not.toContain('cancel-in-progress: true')
  })

  it('skips a push that only changes files no check reads', () => {
    const list = beforeDeploy.match(/paths-ignore:\s*\[([^\]]*)\]/)?.[1] ?? ''
    const ignored = [...list.matchAll(/'([^']+)'/g)].map((match) => match[1])

    expect(ignored).toEqual([
      'KANBAN.md',
      'CLAUDE_HANDOFF.md',
      'CLAUDE.md',
      'AGENTS.md',
      'docs/**',
      '.claude/**',
    ])
  })

  it('deploys only after the checks pass', () => {
    expect(deploy).toContain('needs: [checks, e2e]')
    for (const command of ['npm run lint', 'npm run typecheck', 'npm test', 'npm run test:e2e']) {
      expect(beforeDeploy).toContain(command)
    }
  })

  it('runs every Playwright project in full', () => {
    const config = readFileSync(new URL('../playwright.config.ts', import.meta.url), 'utf8')
    const projects = [...config.matchAll(/\{ name: '([^']+)', use:/g)].map((match) => match[1])
    const entry = /- project: (\S+)\n\s+browser: \S+\n\s+shard: (\d+)\/(\d+)/g
    const jobs = [...beforeDeploy.matchAll(entry)].map(([, project, part, parts]) => ({
      project,
      part: Number(part),
      parts: Number(parts),
    }))

    expect(projects.length).toBeGreaterThan(0)
    expect([...new Set(jobs.map(({ project }) => project))]).toEqual(projects)
    // Every part of a split project runs, or some of its tests never would.
    for (const project of projects) {
      const own = jobs.filter((job) => job.project === project)
      expect(own.map(({ part }) => part)).toEqual(own.map((_, index) => index + 1))
      expect(own.every(({ parts }) => parts === own.length)).toBe(true)
    }
    expect(beforeDeploy).toContain(
      'npm run test:e2e -- --project=${{ matrix.project }} --shard=${{ matrix.shard }}',
    )
  })

  it('deploys only when chosen', () => {
    expect(beforeDeploy).toContain("tags: ['deploy-*']")
    expect(beforeDeploy).toMatch(/deploy:\n(?: {8}.*\n)*? {8}default: false/)
    expect(deploy).toContain("startsWith(github.ref, 'refs/tags/deploy-')")
    expect(deploy).toContain("inputs.deploy && github.ref == 'refs/heads/main'")
  })

  it('publishes only the newest commit of main', () => {
    expect(deploy).toContain('test "$GITHUB_SHA" = "$(git rev-parse origin/main)"')
  })

  it('does not let a push replace a deploy asked for by hand', () => {
    expect(beforeDeploy).toContain('group: ci-${{ github.ref }}-${{ github.event_name }}')
  })

  it('keeps the deploy token in the production environment', () => {
    expect(deploy).toContain('environment: production')
  })

  it('gives the deploy token only to the deploy job', () => {
    expect(beforeDeploy).not.toContain('secrets.')
    expect(deploy).toContain('secrets.CLOUDFLARE_DEPLOY_TOKEN')
  })
})
