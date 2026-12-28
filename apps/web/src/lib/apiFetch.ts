export type SessionLoss = 'signed-out' | 'not-member'

let listener: ((reason: SessionLoss) => void) | undefined

export function onSessionLost(callback: (reason: SessionLoss) => void): void {
  listener = callback
}

/**
 * `fetch` for the API that notices a lost session. Redirects are not followed: an expired Access
 * session answers with a cross-origin redirect to its login page, which would otherwise fail
 * exactly like a network error.
 */
export async function apiFetch(url: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(url, { ...init, redirect: 'manual' })
  if (response.type === 'opaqueredirect' || response.status === 401) listener?.('signed-out')
  else if (response.status === 403) listener?.('not-member')
  return response
}
