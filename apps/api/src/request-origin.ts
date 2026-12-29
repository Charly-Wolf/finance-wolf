import { createMiddleware } from 'hono/factory'

const SAFE_METHODS = new Set(['GET', 'HEAD', 'OPTIONS'])

/**
 * Refuses writes that another site makes the browser send with the member's Access cookie. Pages
 * cannot forge either header. A request without both does not come from a current browser, and it
 * still needs a valid Access JWT.
 */
export const refuseCrossSiteWrites = createMiddleware(async (c, next) => {
  if (!SAFE_METHODS.has(c.req.method)) {
    const site = c.req.header('sec-fetch-site')
    const origin = c.req.header('origin')
    const allowed =
      site !== undefined
        ? site === 'same-origin' || site === 'none'
        : origin === undefined || origin === new URL(c.req.url).origin
    if (!allowed) {
      return c.json(
        { error: { code: 'cross_site_request', message: 'Writes from another site are refused' } },
        403,
      )
    }
  }
  await next()
})

/** `apps/web/public/_headers` covers the page; Cloudflare does not apply it to Worker responses. */
export const apiHeaders = createMiddleware(async (c, next) => {
  await next()
  c.header('x-content-type-options', 'nosniff')
  c.header('content-security-policy', "default-src 'none'; frame-ancestors 'none'")
})
