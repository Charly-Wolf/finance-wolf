import { ref } from 'vue'
import { apiFetch, onSessionLost } from '../lib/apiFetch'

export type SessionState = 'checking' | 'signed-in' | 'signed-out' | 'not-member' | 'unavailable'

export const session = ref<SessionState>('checking')

onSessionLost((reason) => {
  session.value = reason
})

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
