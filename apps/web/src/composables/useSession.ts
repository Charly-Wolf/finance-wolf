import type { Person } from '@finance-wolf/shared'
import { ref } from 'vue'
import { apiFetch, onSessionLost } from '../lib/apiFetch'

export type SessionState = 'checking' | 'signed-in' | 'signed-out' | 'not-member' | 'unavailable'

export const session = ref<SessionState>('checking')
/** Who signed in; only meaningful while the session is `signed-in`. */
export const person = ref<Person>()

onSessionLost((reason) => {
  session.value = reason
})

export async function checkSession(): Promise<void> {
  session.value = 'checking'
  try {
    const response = await apiFetch('/api/me')
    // A 200 that is not the member comes from something else, such as a captive portal.
    if (response.ok) {
      const member = (await response.json()) as { person?: unknown }
      if (member.person === 'C' || member.person === 'D') {
        person.value = member.person
        session.value = 'signed-in'
      }
    }
  } catch {
    // Offline; handled below.
  }
  if (session.value === 'checking') session.value = 'unavailable'
}
