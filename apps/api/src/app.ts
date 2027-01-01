import { drizzle } from 'drizzle-orm/d1'
import { sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { HTTPException } from 'hono/http-exception'
import { routePath } from 'hono/route'
import { buildIcs } from '@finance-wolf/shared'
import { accessAuth, type AuthBindings, type AuthVariables } from './auth'
import { balanceRoutes } from './balances'
import { bankCheckRoutes } from './bank-checks'
import { categoryRoutes } from './categories'
import { incomeConceptRoutes } from './income-concepts'
import { devPickerRoutes } from './dev-picker'
import { logError } from './log-error'
import { movementRoutes } from './movements'
import { obligationRoutes } from './obligations'
import { openingRoutes } from './opening'
import { pulseRoutes } from './pulse'
import { settingsRoutes } from './settings'
import { apiHeaders, refuseCrossSiteWrites } from './request-origin'
import { transactionRoutes } from './transactions'
import { transcriptionRoutes } from './transcriptions'

type AppBindings = Env & AuthBindings & { CALENDAR_TOKEN?: string }

export const app = new Hono<{ Bindings: AppBindings; Variables: AuthVariables }>()

app.route('/', devPickerRoutes)
app.use('/api/*', apiHeaders, refuseCrossSiteWrites, accessAuth)
app.route('/', balanceRoutes)
app.route('/', bankCheckRoutes)
app.route('/', categoryRoutes)
app.route('/', incomeConceptRoutes)
app.route('/', movementRoutes)
app.route('/', transactionRoutes)
app.route('/', transcriptionRoutes)
app.route('/', obligationRoutes)
app.route('/', openingRoutes)
app.route('/', pulseRoutes)
app.route('/', settingsRoutes)

app.onError((error, c) => {
  if (error instanceof HTTPException) return error.getResponse()
  logError(`${c.req.method} ${routePath(c, -1)}`, error)
  return c.json({ error: { code: 'internal_error', message: 'Unexpected error' } }, 500)
})

function constantTimeEqual(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a)
  const y = new TextEncoder().encode(b)
  let diff = x.length ^ y.length
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0)
  return diff === 0
}

// Read by Google Calendar, which cannot log in: the secret token in the URL is the only protection.
// It lists no events until there are real bills (FW-030).
app.get('/api/calendar/:file', (c) => {
  const file = c.req.param('file')
  const token = file.endsWith('.ics') ? file.slice(0, -4) : ''
  const expected = c.env.CALENDAR_TOKEN
  if (!expected || !constantTimeEqual(token, expected)) return c.notFound()

  return c.body(buildIcs([], new Date()), 200, {
    'content-type': 'text/calendar; charset=utf-8',
    'cache-control': 'no-store',
  })
})

const MAX_PDF_BYTES = 10 * 1024 * 1024

app.get('/api/me', (c) => c.json(c.get('member')))

// Navigating here skips the cached app shell, so Cloudflare Access can ask for a new login code.
app.get('/api/login', (c) => c.redirect('/', 302))

// Target of the PWA share_target, which the manifest does not declare for now (FW-074): Android posts shared files here as multipart/form-data.
app.post('/api/documents/inbox', async (c) => {
  const form = await c.req.formData()
  const files = form.getAll('files').filter((f): f is File => typeof f !== 'string')
  if (files.length === 0) return c.json({ error: 'no files' }, 400)

  const checked: { file: File; bytes: ArrayBuffer }[] = []
  for (const file of files) {
    if (file.size > MAX_PDF_BYTES) return c.json({ error: 'file too large' }, 413)
    const bytes = await file.arrayBuffer()
    const magic = new TextDecoder().decode(bytes.slice(0, 5))
    if (magic !== '%PDF-') return c.json({ error: 'only PDF files are accepted' }, 415)
    checked.push({ file, bytes })
  }

  const day = new Date().toISOString().slice(0, 10)
  for (const { file, bytes } of checked) {
    await c.env.DOCS.put(`inbox/${day}/${crypto.randomUUID()}.pdf`, bytes, {
      httpMetadata: { contentType: 'application/pdf' },
      customMetadata: { originalName: file.name },
    })
  }
  return c.redirect(`/?shared=${checked.length}`, 303)
})

app.get('/api/health', async (c) => {
  try {
    await drizzle(c.env.DB).run(sql`SELECT 1`)
    return c.json({ status: 'ok', db: 'ok' })
  } catch {
    return c.json({ status: 'ok', db: 'error' }, 503)
  }
})
