// Local development only: the host name says which sibling is using the app, so both can be open at
// once. Every entry point goes through localPickerHost, which is closed unless both dev vars are set.
import { Hono } from 'hono'
import type { AuthBindings, Person } from './auth'

const PEOPLE = [
  { person: 'C', name: 'Carlos', host: 'carlos.localhost' },
  { person: 'D', name: 'Daniela', host: 'daniela.localhost' },
] as const

const LOCAL_HOSTS = new Set<string>([
  'localhost',
  '127.0.0.1',
  '[::1]',
  ...PEOPLE.map(({ host }) => host),
])

function localPickerHost(env: AuthBindings, url: string): string | undefined {
  if (env.ENVIRONMENT !== 'development' || env.DEV_USER_PICKER !== 'true') return undefined
  const { hostname } = new URL(url)
  return LOCAL_HOSTS.has(hostname) ? hostname : undefined
}

export function pickedPerson(env: AuthBindings, url: string): Person | undefined {
  const hostname = localPickerHost(env, url)
  return PEOPLE.find(({ host }) => host === hostname)?.person
}

function pickerPage(port: string): string {
  const people = PEOPLE.map(({ name, host }) => ({
    name,
    url: `http://${host}${port ? `:${port}` : ''}/`,
  }))
  return `<!doctype html>
<html lang="es">
<meta charset="utf-8">
<meta name="viewport" content="width=device-width, initial-scale=1">
<title>Finance Wolf local</title>
<style>
  body { margin: 0; padding: 16px; font-family: system-ui, sans-serif; }
  main { display: flex; gap: 16px; }
  a { display: block; padding: 8px 0; }
  iframe { width: 390px; height: 844px; border: 1px solid #888; border-radius: 12px; }
</style>
<main>
${people
  .map(
    ({ name, url }) => `<section>
<a href="${url}">${name}</a>
<iframe title="${name}" src="${url}"></iframe>
</section>`,
  )
  .join('\n')}
</main>
</html>`
}

export const devPickerRoutes = new Hono<{ Bindings: Env & AuthBindings }>()

// Registered ahead of the auth middleware. Anywhere else it passes on, so auth applies as usual.
devPickerRoutes.get('/api/dev', async (c, next) => {
  if (!localPickerHost(c.env, c.req.url)) return next()
  return c.html(pickerPage(new URL(c.req.url).port))
})
