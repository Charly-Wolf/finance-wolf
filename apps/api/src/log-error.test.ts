import { env } from 'cloudflare:workers'
import { DrizzleQueryError } from 'drizzle-orm'
import { afterEach, beforeEach, describe, expect, it, vi, type MockInstance } from 'vitest'
import { app } from './app'
import worker from './index'
import { logError } from './log-error'

const secrets = ['987654321', 'Regalo de Daniela', 'carlos@example.test']
const failure = () =>
  new DrizzleQueryError(
    'insert into "transaction" values (?, ?, ?)',
    secrets,
    new Error(`D1_ERROR: ${secrets.join(' ')}: SQLITE_BUSY`),
  )

let log: MockInstance<typeof console.error>
// Error objects hide their message from JSON.stringify.
const logged = () =>
  log.mock.calls
    .flat()
    .map((part) => (part instanceof Error ? `${part.stack} ${part.cause}` : JSON.stringify(part)))
    .join('\n')

function expectNoSecrets(text: string) {
  for (const secret of secrets) expect(text).not.toContain(secret)
}

beforeEach(() => {
  log = vi.spyOn(console, 'error').mockImplementation(() => {})
})
afterEach(() => {
  vi.restoreAllMocks()
})

/** A database where every query fails with the figures in the error. */
const failingDb = {
  prepare: () => {
    throw failure()
  },
} as unknown as D1Database

describe('logError', () => {
  it('logs the operation, the kind of error and the SQLite code, and nothing else', () => {
    logError('POST /api/transactions', failure())

    expect(log).toHaveBeenCalledExactlyOnceWith('Unexpected error', {
      operation: 'POST /api/transactions',
      error: 'DrizzleQueryError',
      code: 'SQLITE_BUSY',
    })
  })

  it('does not take a code from the query parameters', () => {
    logError('test', new DrizzleQueryError('insert', ['SQLITE_REGALO'], new Error('SQLITE_BUSY')))

    expect(log).toHaveBeenCalledExactlyOnceWith('Unexpected error', {
      operation: 'test',
      error: 'DrizzleQueryError',
      code: 'SQLITE_BUSY',
    })
  })

  it('copes with something thrown that is not an error', () => {
    logError('test', secrets.join(' '))

    expect(log).toHaveBeenCalledExactlyOnceWith('Unexpected error', {
      operation: 'test',
      error: 'string',
    })
  })
})

describe('an unexpected failure', () => {
  const bindings = {
    ...env,
    DB: failingDb,
    ENVIRONMENT: 'development',
    DEV_AUTH_EMAIL: 'carlos@example.test',
    MEMBERS: '{"carlos@example.test":"C"}',
  }

  it('answers a generic 500 and logs the route without private data', async () => {
    const response = await app.request(
      '/api/categories/private-id',
      {
        method: 'PATCH',
        headers: { 'content-type': 'application/json' },
        body: JSON.stringify({ name: 'Regalo de Daniela' }),
      },
      bindings,
    )

    expect(response.status).toBe(500)
    expect(response.headers.get('x-content-type-options')).toBe('nosniff')
    const body = await response.text()
    expect(JSON.parse(body)).toMatchObject({ error: { code: 'internal_error' } })
    expectNoSecrets(body)
    expect(logged()).toContain('PATCH /api/categories/:id')
    expect(logged()).not.toContain('private-id')
    expectNoSecrets(logged())
  })

  it('fails the scheduled run without private data', async () => {
    const pending: Promise<unknown>[] = []
    worker.scheduled(
      { scheduledTime: Date.UTC(2026, 11, 1), cron: '0 3 1 * *', noRetry() {} } as never,
      { ...env, DB: failingDb },
      { waitUntil: (promise: Promise<unknown>) => pending.push(promise) } as never,
    )

    const error = await Promise.all(pending).then(
      () => undefined,
      (reason: unknown) => reason as Error,
    )
    expect(error).toBeInstanceOf(Error)
    expectNoSecrets(`${error?.stack} ${error?.cause}`)
    expect(logged()).toContain('SQLITE_BUSY')
    expectNoSecrets(logged())
  })
})
