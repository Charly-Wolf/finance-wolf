// The design system lives in one file, `apps/web/src/tokens.css`. The mockups open without a
// server, so they keep a copy, and these tests stop the two from drifting apart.
import { readdirSync, readFileSync } from 'node:fs'
import { describe, expect, it } from 'vitest'

const read = (path: string) => readFileSync(new URL(`../${path}`, import.meta.url), 'utf8')
const tokens = read('apps/web/src/tokens.css')
const root = /:root \{([^}]*)\}/.exec(tokens)?.[1] ?? ''
const values = new Map(
  [...root.matchAll(/(--[\w-]+):\s*([^;]+);/g)].map(([, name = '', value = '']) => [name, value]),
)

function luminance(token: string) {
  const hex = (values.get(token) ?? '').replace(/^#(.)(.)(.)$/, '#$1$1$2$2$3$3')
  if (!/^#[\da-f]{6}$/.test(hex)) throw new Error(`${token} is not a plain colour`)
  const [r = 0, g = 0, b = 0] = [1, 3, 5].map((at) => {
    const part = parseInt(hex.slice(at, at + 2), 16) / 255
    return part <= 0.04045 ? part / 12.92 : ((part + 0.055) / 1.055) ** 2.4
  })
  return 0.2126 * r + 0.7152 * g + 0.0722 * b
}

function contrast(one: string, other: string) {
  const [dark = 0, light = 0] = [luminance(one), luminance(other)].sort((a, b) => a - b)
  return (light + 0.05) / (dark + 0.05)
}

describe('design system', () => {
  it.each([
    ['docs/mockups/tokens.css', 'apps/web/src/tokens.css'],
    ['docs/mockups/icon.svg', 'apps/web/public/icon.svg'],
  ])('%s is the same as in the app', (copy, original) => {
    expect(read(copy)).toBe(read(original))
  })

  it.each(['apps/web/src/styles.css', 'docs/mockups/styles.css'])(
    '%s does not give a token another value',
    (path) => {
      const declared = [...read(path).matchAll(/(--[\w-]+)\s*:/g)].map(([, name = '']) => name)
      expect(declared.filter((name) => values.has(name))).toEqual([])
    },
  )

  it.each(['docs/design-system.md', 'docs/mockups/design-system.html'])(
    '%s names every token',
    (path) => {
      const named = new Set(read(path).match(/--[a-z][\w-]*/g))
      expect(values.size).toBeGreaterThan(0)
      expect([...values.keys()].filter((name) => !named.has(name))).toEqual([])
    },
  )

  const source = new URL('../apps/web/src/', import.meta.url)
  // The token file itself, the category tones, the opening animation and the drawn flags.
  const own = /(tokens\.css|categoryTones\.css|splash\.css|MoneyText\.vue)$/
  const written = (pattern: RegExp) =>
    readdirSync(source, { recursive: true, encoding: 'utf8' })
      .filter((file) => /\.(vue|css)$/.test(file) && !own.test(file))
      .flatMap((file) =>
        [...readFileSync(new URL(file, source), 'utf8').matchAll(pattern)].map(
          ([found]) => `${file}: ${found.trim()}`,
        ),
      )

  it('no component writes a colour by hand', () => {
    expect(written(/#(?:[\da-f]{8}|[\da-f]{6}|[\da-f]{3,4})\b|\b(?:rgba?|hsla?)\(/gi)).toEqual([])
  })

  // 16 px keeps the iPhone from zooming into a field; 44 px is the amount being typed.
  it('letter sizes come from the tokens', () => {
    expect(written(/font-size:(?!\s*(?:var\(|inherit|16px|44px))[^;]+/g)).toEqual([])
  })

  // Besides the tokens: circles, the top of a sheet, the desktop frame and 1 px of a drawing.
  it('corners come from the tokens', () => {
    const allowed = /var\(|calc\(var|inherit|0\b|50%|1px|24px 24px 0 0|28px/.source
    expect(written(new RegExp(`border-radius:(?!\\s*(?:${allowed}))[^;]+`, 'g'))).toEqual([])
  })

  it.each([
    ['--text', '--bg'],
    ['--muted', '--card'],
    ['--muted', '--bg'],
    ['--card', '--brand'],
    ['--on-fill', '--carlos'],
    ['--on-fill', '--dani'],
    ['--brand', '--brand-soft'],
    ['--money', '--money-soft'],
    ['--bills', '--bills-soft'],
    ['--ok', '--ok-soft'],
    ['--warn-text', '--warn-soft'],
    ['--bad-text', '--bad-soft'],
    ['--carlos', '--carlos-soft'],
    ['--dani', '--dani-soft'],
  ])('%s can be read on %s', (text, background) => {
    expect(contrast(text, background)).toBeGreaterThanOrEqual(4.5)
  })
})
