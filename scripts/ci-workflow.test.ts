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
    expect(deploy).toContain('needs: verify')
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
