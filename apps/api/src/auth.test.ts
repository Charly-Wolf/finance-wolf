/// <reference types="vite/client" />

import { afterAll, beforeAll, describe, expect, it, vi } from 'vitest'
import { exportJWK, generateKeyPair, SignJWT } from 'jose'
import { app } from './app'
import wranglerConfig from '../wrangler.jsonc?raw'

const teamDomain = 'access.example.cloudflareaccess.com'
const issuer = `https://${teamDomain}`
const audience = 'test-audience'
const memberEmail = 'carlos@example.test'
const bindings = {
  ACCESS_TEAM_DOMAIN: teamDomain,
  ACCESS_AUD: audience,
  MEMBERS: JSON.stringify({ [memberEmail]: 'C', 'sister@example.test': 'D' }),
}

let privateKey: CryptoKey
let otherPrivateKey: CryptoKey
let publicJwk: Awaited<ReturnType<typeof exportJWK>>

async function makeToken(
  options: {
    iss?: string
    aud?: string
    exp?: number
    email?: string
    key?: CryptoKey
  } = {},
): Promise<string> {
  let token = new SignJWT({ email: options.email ?? memberEmail }).setProtectedHeader({
    alg: 'RS256',
    kid: 'test-key',
  })
  if (options.iss !== undefined) token = token.setIssuer(options.iss)
  else token = token.setIssuer(issuer)
  if (options.aud !== undefined) token = token.setAudience(options.aud)
  else token = token.setAudience(audience)
  if (options.exp !== undefined) token = token.setExpirationTime(options.exp)
  else token = token.setExpirationTime('5m')
  token = token.setIssuedAt()
  return token.sign(options.key ?? privateKey)
}

function authHeader(token: string): HeadersInit {
  return { 'Cf-Access-Jwt-Assertion': token }
}

describe('Cloudflare Access authentication', () => {
  beforeAll(async () => {
    const pair = await generateKeyPair('RS256')
    const otherPair = await generateKeyPair('RS256')
    privateKey = pair.privateKey
    otherPrivateKey = otherPair.privateKey
    publicJwk = await exportJWK(pair.publicKey)
    publicJwk.kid = 'test-key'
    publicJwk.alg = 'RS256'
    publicJwk.use = 'sig'

    vi.stubGlobal(
      'fetch',
      vi.fn(
        async () =>
          new Response(JSON.stringify({ keys: [publicJwk] }), {
            headers: { 'content-type': 'application/json' },
          }),
      ),
    )
  })

  afterAll(() => {
    vi.unstubAllGlobals()
  })

  it('rejects a missing JWT', async () => {
    const response = await app.request('/api/me', {}, bindings)

    expect(response.status).toBe(401)
  })

  it('rejects an expired JWT', async () => {
    const response = await app.request(
      '/api/me',
      { headers: authHeader(await makeToken({ exp: Math.floor(Date.now() / 1000) - 60 })) },
      bindings,
    )

    expect(response.status).toBe(401)
  })

  it('rejects a JWT without an expiry claim', async () => {
    const token = await new SignJWT({ email: memberEmail })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
      .setIssuer(issuer)
      .setAudience(audience)
      .setIssuedAt()
      .sign(privateKey)
    const response = await app.request('/api/me', { headers: authHeader(token) }, bindings)

    expect(response.status).toBe(401)
  })

  it('rejects a JWT with the wrong issuer', async () => {
    const response = await app.request(
      '/api/me',
      { headers: authHeader(await makeToken({ iss: 'https://other.cloudflareaccess.com' })) },
      bindings,
    )

    expect(response.status).toBe(401)
  })

  it('rejects a JWT with the wrong audience', async () => {
    const response = await app.request(
      '/api/me',
      { headers: authHeader(await makeToken({ aud: 'another-app' })) },
      bindings,
    )

    expect(response.status).toBe(401)
  })

  it('rejects a JWT signed by a key outside the team JWKS', async () => {
    const response = await app.request(
      '/api/me',
      { headers: authHeader(await makeToken({ key: otherPrivateKey })) },
      bindings,
    )

    expect(response.status).toBe(401)
  })

  it('rejects a verified email that is not a member', async () => {
    const token = await new SignJWT({ email: 'unknown@example.test' })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
      .setIssuer(issuer)
      .setAudience(audience)
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privateKey)
    const response = await app.request('/api/me', { headers: authHeader(token) }, bindings)

    expect(response.status).toBe(403)
  })

  it('does not treat inherited object properties as member mappings', async () => {
    const token = await new SignJWT({ email: 'constructor' })
      .setProtectedHeader({ alg: 'RS256', kid: 'test-key' })
      .setIssuer(issuer)
      .setAudience(audience)
      .setIssuedAt()
      .setExpirationTime('5m')
      .sign(privateKey)
    const response = await app.request(
      '/api/me',
      { headers: authHeader(token) },
      { ...bindings, MEMBERS: '{}' },
    )

    expect(response.status).toBe(403)
  })

  it('returns the verified member identity from GET /api/me', async () => {
    const response = await app.request(
      '/api/me',
      { headers: authHeader(await makeToken()) },
      bindings,
    )

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ email: memberEmail, person: 'C' })
  })

  it('maps Daniela to person code D', async () => {
    const response = await app.request(
      '/api/me',
      { headers: authHeader(await makeToken({ email: 'sister@example.test' })) },
      bindings,
    )

    expect(response.status).toBe(200)
    expect(await response.json()).toEqual({ email: 'sister@example.test', person: 'D' })
  })

  it('redirects a signed-in member from GET /api/login to the app', async () => {
    const response = await app.request(
      '/api/login',
      { headers: authHeader(await makeToken()) },
      bindings,
    )

    expect(response.status).toBe(302)
    expect(response.headers.get('location')).toBe('/')
  })

  it('exempts only the GET calendar feed route', async () => {
    const response = await app.request(
      '/api/calendar/calendar-secret.ics',
      {},
      { ...bindings, CALENDAR_TOKEN: 'calendar-secret' },
    )
    const postResponse = await app.request(
      '/api/calendar/calendar-secret.ics',
      { method: 'POST' },
      { ...bindings, CALENDAR_TOKEN: 'calendar-secret' },
    )
    const nestedPathResponse = await app.request(
      '/api/calendar/calendar-secret.ics/extra',
      {},
      { ...bindings, CALENDAR_TOKEN: 'calendar-secret' },
    )

    expect(response.status).toBe(200)
    expect(postResponse.status).toBe(401)
    expect(nestedPathResponse.status).toBe(401)
  })

  it('uses DEV_AUTH_EMAIL only in development', async () => {
    const developmentResponse = await app.request(
      '/api/me',
      {},
      {
        ...bindings,
        ENVIRONMENT: 'development',
        DEV_AUTH_EMAIL: memberEmail,
      },
    )
    const productionResponse = await app.request(
      '/api/me',
      {},
      {
        ...bindings,
        ENVIRONMENT: 'production',
        DEV_AUTH_EMAIL: memberEmail,
      },
    )

    expect(developmentResponse.status).toBe(200)
    expect(productionResponse.status).toBe(401)
  })

  it('does not configure DEV_AUTH_EMAIL in wrangler.jsonc', async () => {
    expect(wranglerConfig).not.toMatch(/\bDEV_AUTH_EMAIL\b/)
  })
})
