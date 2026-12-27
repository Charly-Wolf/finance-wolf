import { env } from 'cloudflare:workers'
import { describe, expect, it } from 'vitest'
import { app } from './app'

const pdfBytes = (extra = '') => new TextEncoder().encode(`%PDF-1.4\n${extra}\n%%EOF`)

function upload(file: File | undefined) {
  const form = new FormData()
  if (file) form.append('files', file)
  return app.request(
    '/api/documents/inbox',
    { method: 'POST', body: form, redirect: 'manual' },
    {
      ...env,
      ENVIRONMENT: 'development',
      DEV_AUTH_EMAIL: 'carlos@example.test',
      MEMBERS: JSON.stringify({ 'carlos@example.test': 'C' }),
    },
  )
}

describe('POST /api/documents/inbox', () => {
  it('stores a shared PDF in the inbox and redirects to the app', async () => {
    const response = await upload(
      new File([pdfBytes('hello')], 'bill.pdf', { type: 'application/pdf' }),
    )

    expect(response.status).toBe(303)
    expect(response.headers.get('location')).toBe('/?shared=1')
    const { objects } = await env.DOCS.list({ prefix: 'inbox/' })
    expect(objects).toHaveLength(1)
    const stored = await env.DOCS.get(objects[0]!.key)
    expect(await stored!.text()).toContain('hello')
    expect(stored!.customMetadata).toEqual({ originalName: 'bill.pdf' })
  })

  it('rejects a file that is not a PDF even if it claims to be one', async () => {
    const response = await upload(
      new File(['<html></html>'], 'fake.pdf', { type: 'application/pdf' }),
    )

    expect(response.status).toBe(415)
    const { objects } = await env.DOCS.list({ prefix: 'inbox/fake' })
    expect(objects).toHaveLength(0)
  })

  it('rejects files over 10 MB', async () => {
    const big = new Uint8Array(10 * 1024 * 1024 + 1)
    big.set(pdfBytes())
    const response = await upload(new File([big], 'big.pdf', { type: 'application/pdf' }))

    expect(response.status).toBe(413)
  })

  it('rejects a request without files', async () => {
    const response = await upload(undefined)

    expect(response.status).toBe(400)
  })
})
