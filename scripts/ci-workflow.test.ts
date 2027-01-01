import { execFileSync, spawnSync } from 'node:child_process'
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from 'node:fs'
import { tmpdir } from 'node:os'
import { dirname, join } from 'node:path'
import { afterEach, describe, expect, it } from 'vitest'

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

  it('runs every Playwright project, each in its own job', () => {
    const config = readFileSync(new URL('../playwright.config.ts', import.meta.url), 'utf8')
    const projects = [...config.matchAll(/\{ name: '([^']+)', use:/g)].map((match) => match[1])
    const matrix = [...beforeDeploy.matchAll(/- project: (\S+)/g)].map((match) => match[1])

    expect(projects.length).toBeGreaterThan(0)
    expect(matrix).toEqual(projects)
    expect(beforeDeploy).toMatch(/npm run test:e2e -- --project=\$\{\{ matrix\.project \}\}$/m)
  })

  it('deploys only when chosen', () => {
    expect(beforeDeploy).toContain("tags: ['deploy-*']")
    expect(beforeDeploy).toMatch(/deploy:\n(?: {8}.*\n)*? {8}default: false/)
    expect(deploy).toContain("startsWith(github.ref, 'refs/tags/deploy-')")
    expect(deploy).toContain("inputs.deploy && github.ref == 'refs/heads/main'")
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

describe('the check for the newest code of main', () => {
  const folders: string[] = []
  afterEach(() => {
    for (const folder of folders.splice(0)) rmSync(folder, { recursive: true, force: true })
  })

  const step =
    /- name: Refuse a commit[^\n]*\n {8}run: \|\n((?: {10}.*\n)+)/.exec(deploy)?.[1] ?? ''

  /** Runs the step for a commit of `main` that was followed by a change to each of `later`. */
  function check(later: string[], { onMain = true } = {}) {
    const folder = mkdtempSync(join(tmpdir(), 'deploy-'))
    folders.push(folder)
    const git = (...args: string[]) =>
      execFileSync(
        'git',
        [
          '-c',
          'user.name=t',
          '-c',
          'user.email=t@example.test',
          '-c',
          'commit.gpgsign=false',
          ...args,
        ],
        { cwd: folder, encoding: 'utf8', stdio: 'pipe' },
      ).trim()
    const commit = (path: string) => {
      mkdirSync(dirname(join(folder, path)), { recursive: true })
      writeFileSync(join(folder, path), path)
      git('add', '-A')
      git('commit', '-m', path)
    }
    git('init', '-b', 'main')
    git('remote', 'add', 'origin', folder)
    commit('apps/first.ts')
    if (!onMain) git('checkout', '-b', 'other')
    if (!onMain) commit('docs/other.md')
    const sha = git('rev-parse', 'HEAD')
    if (!onMain) git('checkout', 'main')
    for (const path of later) commit(path)
    return spawnSync('bash', ['-e', '-c', step], {
      cwd: folder,
      env: { ...process.env, GITHUB_SHA: sha },
    }).status
  }

  it('deploys the newest commit', () => {
    expect(step).not.toBe('')
    expect(check([])).toBe(0)
  })

  it('deploys when only files no check reads came after', () => {
    expect(check(['KANBAN.md', 'docs/archive/a.md', '.claude/skills/a/SKILL.md'])).toBe(0)
  })

  it('refuses when code came after, also together with docs', () => {
    expect(check(['apps/second.ts'])).toBe(1)
    expect(check(['docs/a.md', 'apps/api/drizzle/0001.sql'])).toBe(1)
    expect(check(['README.md'])).toBe(1)
  })

  it('refuses a commit that is not on main', () => {
    expect(check([], { onMain: false })).toBe(1)
  })
})
