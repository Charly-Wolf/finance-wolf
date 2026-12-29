import { DrizzleQueryError } from 'drizzle-orm'

function sqliteCode(error: unknown): string | undefined {
  for (let cause = error, depth = 0; cause instanceof Error && depth < 5; depth++) {
    // Its message holds the query parameters, which are typed by the user.
    const message = cause instanceof DrizzleQueryError ? '' : cause.message
    const code = /\bSQLITE_[A-Z_]+\b/.exec(message)?.[0]
    if (code) return code
    cause = cause.cause
  }
  return undefined
}

/**
 * Never logs the error itself: Drizzle puts the query parameters in the message, so amounts,
 * descriptions and emails would end up in the logs. `operation` must not hold data either: use the
 * route pattern, not the URL (the one of the calendar carries its token).
 */
export function logError(operation: string, error: unknown): void {
  const code = sqliteCode(error)
  console.error('Unexpected error', {
    operation,
    error: error instanceof Error ? error.constructor.name : typeof error,
    ...(code ? { code } : {}),
  })
}
