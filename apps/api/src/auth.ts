import { createRemoteJWKSet, errors, jwtVerify } from 'jose'
import type { Context } from 'hono'
import { createMiddleware } from 'hono/factory'
import { pickedPerson } from './dev-picker'
import { logError } from './log-error'

export type Person = 'C' | 'D'

export type AuthBindings = {
  ACCESS_TEAM_DOMAIN?: string
  ACCESS_AUD?: string
  MEMBERS?: string
  ENVIRONMENT?: string
  DEV_AUTH_EMAIL?: string
  DEV_USER_PICKER?: string
}

export type AuthVariables = {
  member: { email: string; person: Person }
}

type AuthEnv = {
  Bindings: Env & AuthBindings
  Variables: AuthVariables
}

const jwksByDomain = new Map<string, ReturnType<typeof createRemoteJWKSet>>()

function getJwks(teamDomain: string): ReturnType<typeof createRemoteJWKSet> {
  let jwks = jwksByDomain.get(teamDomain)
  if (!jwks) {
    const issuer = `https://${teamDomain}`
    jwks = createRemoteJWKSet(new URL('/cdn-cgi/access/certs', issuer))
    jwksByDomain.set(teamDomain, jwks)
  }
  return jwks
}

function parseMembers(value?: string): Map<string, Person> | undefined {
  if (!value) return undefined

  try {
    const parsed: unknown = JSON.parse(value)
    if (typeof parsed !== 'object' || parsed === null || Array.isArray(parsed)) return undefined

    const members = new Map<string, Person>()
    for (const [email, person] of Object.entries(parsed)) {
      if (person !== 'C' && person !== 'D') return undefined
      members.set(email.toLowerCase(), person)
    }
    return members
  } catch {
    return undefined
  }
}

function jsonError(c: Context<AuthEnv>, status: 401 | 403 | 503, code: string, message: string) {
  return c.json({ error: { code, message } }, status)
}

export const accessAuth = createMiddleware<{
  Bindings: Env & AuthBindings
  Variables: AuthVariables
}>(async (c, next) => {
  const isCalendarFeed = c.req.method === 'GET' && /^\/api\/calendar\/[^/]*\.ics$/.test(c.req.path)
  if (isCalendarFeed) {
    await next()
    return
  }

  const members = parseMembers(c.env.MEMBERS)
  const picked = pickedPerson(c.env, c.req.url)

  let email: string | undefined
  if (picked) {
    // Empty when MEMBERS has nobody for that person, which ends as not_a_member.
    email = [...(members ?? [])].find(([, person]) => person === picked)?.[0] ?? ''
  } else if (c.env.ENVIRONMENT === 'development' && c.env.DEV_AUTH_EMAIL) {
    email = c.env.DEV_AUTH_EMAIL
  } else {
    const token = c.req.header('Cf-Access-Jwt-Assertion')
    const teamDomain = c.env.ACCESS_TEAM_DOMAIN
    const audience = c.env.ACCESS_AUD
    if (!token)
      return jsonError(c, 401, 'unauthorized', 'A valid Cloudflare Access JWT is required')
    if (!teamDomain || !audience) {
      return jsonError(c, 503, 'auth_unavailable', 'Cloudflare Access is not configured')
    }

    try {
      const { payload } = await jwtVerify(token, getJwks(teamDomain), {
        issuer: `https://${teamDomain}`,
        audience,
        algorithms: ['RS256'],
        requiredClaims: ['exp'],
      })
      if (typeof payload.email !== 'string' || !payload.email.trim()) {
        return jsonError(c, 401, 'unauthorized', 'The Access JWT has no valid email claim')
      }
      email = payload.email
    } catch (error) {
      if (error instanceof errors.JOSEError) {
        return jsonError(c, 401, 'unauthorized', 'The Cloudflare Access JWT is invalid')
      }
      logError('Cloudflare Access JWT verification', error)
      return jsonError(c, 503, 'auth_unavailable', 'Cloudflare Access verification is unavailable')
    }
  }

  if (!members) {
    return jsonError(c, 503, 'auth_unavailable', 'The member mapping is not configured')
  }

  const normalizedEmail = email.trim().toLowerCase()
  const person = members.get(normalizedEmail)
  if (!person) return jsonError(c, 403, 'not_a_member', 'This account is not a Finance Wolf member')

  c.set('member', { email: normalizedEmail, person })
  await next()
})
