import { ref } from 'vue'

export type SessionState = 'checking' | 'signed-in' | 'signed-out' | 'not-member' | 'unavailable'

export const session = ref<SessionState>('checking')

/**
 * `fetch` for the API that notices a lost session. Redirects are not followed: an expired Access
 * session answers with a cross-origin redirect to its login page, which would otherwise fail
 * exactly like a network error.
 */
export async function apiFetch(url: string, init?: RequestInit): Promise<Response> {
  const response = await fetch(url, { ...init, redirect: 'manual' })
  if (response.type === 'opaqueredirect' || response.status === 401) session.value = 'signed-out'
  else if (response.status === 403) session.value = 'not-member'
  return response
}

export async function checkSession(): Promise<void> {
  session.value = 'checking'
  try {
    const response = await apiFetch('/api/me')
    // A 200 that is not JSON comes from something else, such as a captive portal.
    if (response.ok) {
      await response.json()
      session.value = 'signed-in'
    }
  } catch {
    // Offline; handled below.
  }
  if (session.value === 'checking') session.value = 'unavailable'
}
