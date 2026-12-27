import { drizzle } from 'drizzle-orm/d1'
import { sql } from 'drizzle-orm'
import { Hono } from 'hono'

export const app = new Hono<{ Bindings: Env }>()

const MAX_PDF_BYTES = 10 * 1024 * 1024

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
