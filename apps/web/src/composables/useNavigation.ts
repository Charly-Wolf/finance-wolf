import { nextTick, onMounted, onUnmounted, ref } from 'vue'
import type { Screen } from '../components/screen'

/** What a new movement says about leaving it. */
export interface Entry {
  dirty: boolean
  busy: boolean
}

/**
 * The screen on show, without a router. A new movement adds one history entry, so that the back
 * gesture leaves it and not the app.
 */
export function useNavigation(entry: () => Entry | null | undefined) {
  const screen = ref<Screen>('pulse')
  /** Where to go once the typed movement is discarded; set while that is being asked. */
  const leavingTo = ref<Screen | null>(null)
  const savedMonth = ref<string>()
  let cameFrom: Screen = 'pulse'
  // A reload keeps the entry of the new movement it happened on.
  let inHistory = !!history.state?.entry
  let focused: Element | null = null

  function addHistory() {
    if (inHistory) return
    history.pushState({ entry: true }, '')
    inHistory = true
  }

  function show(next: Screen) {
    leavingTo.value = null
    savedMonth.value = undefined
    screen.value = next
    if (next !== 'quick-add' && inHistory) {
      inHistory = false
      history.back()
    }
  }

  function leave(next: Screen) {
    // While saving, "it is not saved" could not be promised.
    if (entry()?.busy) return
    if (!entry()?.dirty) return show(next)
    focused = document.activeElement
    leavingTo.value = next
  }

  function open(next: Screen) {
    if (screen.value === 'quick-add') {
      if (next !== 'quick-add') leave(next)
      return
    }
    if (next === 'quick-add') {
      cameFrom = screen.value
      addHistory()
    }
    show(next)
  }

  function close() {
    leave(cameFrom)
  }

  function keep() {
    leavingTo.value = null
    // After a back gesture the entry is gone; this tap may add it again.
    addHistory()
    // Once the sheet is gone.
    void nextTick(() => (focused as HTMLElement | null)?.focus())
  }

  function discard() {
    if (leavingTo.value) show(leavingTo.value)
  }

  function saved(date: string) {
    show('history')
    savedMonth.value = date.slice(0, 7)
  }

  function onBack() {
    // Also fires for our own `history.back()`, once the screen has already changed.
    inHistory = false
    if (screen.value !== 'quick-add') return
    if (entry()?.busy) addHistory()
    else leave(cameFrom)
  }

  onMounted(() => window.addEventListener('popstate', onBack))
  onUnmounted(() => window.removeEventListener('popstate', onBack))

  return { screen, leavingTo, savedMonth, open, close, keep, discard, saved }
}
