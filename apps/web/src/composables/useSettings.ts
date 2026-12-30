import type { Settings, SettingsPatch } from '@finance-wolf/shared'
import { readonly, ref } from 'vue'
import { fetchSettings, putSettings } from '../lib/api'
import { setCardPreference } from './useHiddenCard'

/** The signed-in member's settings, or null until they are read. */
const settings = ref<Settings | null>(null)
const loadFailed = ref(false)
/** A read that started before a save ended may still hold the old values. */
let saves = 0

function apply(read: Settings) {
  settings.value = read
  loadFailed.value = false
  setCardPreference('dollars', read.hideDollars)
  setCardPreference('pesos', read.hidePesos)
}

export async function loadSettings() {
  const before = saves
  try {
    const read = await fetchSettings()
    if (before === saves) apply(read)
  } catch {
    loadFailed.value = true
  }
}

export async function saveSettings(change: SettingsPatch) {
  const saved = await putSettings(change)
  saves += 1
  apply(saved)
}

export function useSettings() {
  return { settings: readonly(settings), loadFailed: readonly(loadFailed) }
}
