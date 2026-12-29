import { drizzle } from 'drizzle-orm/d1'
import { sql } from 'drizzle-orm'
import { Hono } from 'hono'
import { buildIcs, type CalendarEvent } from '@finance-wolf/shared'
import { accessAuth, type AuthBindings, type AuthVariables } from './auth'
import { balanceRoutes } from './balances'
import { categoryRoutes } from './categories'
import { devPickerRoutes } from './dev-picker'
import { obligationRoutes } from './obligations'
import { openingRoutes } from './opening'
import { pulseRoutes } from './pulse'
import { transactionRoutes } from './transactions'

type AppBindings = Env & AuthBindings & { CALENDAR_TOKEN?: string }

export const app = new Hono<{ Bindings: AppBindings; Variables: AuthVariables }>()

app.route('/', devPickerRoutes)
app.use('/api/*', accessAuth)
app.route('/', balanceRoutes)
app.route('/', categoryRoutes)
app.route('/', transactionRoutes)
app.route('/', obligationRoutes)
app.route('/', openingRoutes)
app.route('/', pulseRoutes)

function constantTimeEqual(a: string, b: string): boolean {
  const x = new TextEncoder().encode(a)
  const y = new TextEncoder().encode(b)
  let diff = x.length ^ y.length
  for (let i = 0; i < Math.max(x.length, y.length); i++) diff |= (x[i] ?? 0) ^ (y[i] ?? 0)
  return diff === 0
}

// Spike: fake events. Public to Google Calendar, so the secret token in the URL is the only protection.
app.get('/api/calendar/:file', (c) => {
  const file = c.req.param('file')
  const token = file.endsWith('.ics') ? file.slice(0, -4) : ''
  const expected = c.env.CALENDAR_TOKEN
  if (!expected || !constantTimeEqual(token, expected)) return c.notFound()

  const now = new Date()
  const tomorrow = new Date(now.getTime() + 24 * 60 * 60 * 1000)
  const date = tomorrow.toLocaleDateString('en-CA', { timeZone: 'America/Argentina/Buenos_Aires' })
  const events: CalendarEvent[] = [
    {
      uid: 'spike-test@finance-wolf',
      date,
      summary: 'Finance Wolf: test reminder',
      description: 'FW-004 spike event',
    },
  ]
  return c.body(buildIcs(events, now), 200, {
    'content-type': 'text/calendar; charset=utf-8',
    'cache-control': 'no-store',
  })
})

const MAX_PDF_BYTES = 10 * 1024 * 1024

app.get('/api/me', (c) => c.json(c.get('member')))

// Navigating here skips the cached app shell, so Cloudflare Access can ask for a new login code.
app.get('/api/login', (c) => c.redirect('/', 302))

// Target of the PWA share_target: Android posts shared files here as multipart/form-data.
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
