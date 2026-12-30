import { nextTick, onMounted, ref } from 'vue'
import type { Screen } from '../components/screen'
import { setScreenBack, setScreenDepth } from './useBackStack'

/** What a new movement says about leaving it. */
export interface Entry {
  dirty: boolean
  busy: boolean
}

/**
 * The screen on show, without a router. It remembers the screens behind it, so that the back
 * gesture returns to them; on Resumen there are none and it leaves the app.
 */
export function useNavigation(entry: () => Entry | null | undefined) {
  const screen = ref<Screen>('pulse')
  /** Where to go once the typed movement is discarded; set while that is being asked. */
  const leavingTo = ref<Screen | null>(null)
  const savedMonth = ref<string>()
  let behind: Screen[] = []
  let focused: Element | null = null

  const previous = () => behind.at(-1) ?? 'pulse'

  function show(next: Screen) {
    leavingTo.value = null
    savedMonth.value = undefined
    const found = behind.indexOf(next)
    if (next === 'pulse') behind = []
    // Returning to a screen forgets what came after it.
    else if (found >= 0) behind = behind.slice(0, found)
    // A new movement is over once left: "back" never returns to it.
    else if (next !== screen.value && screen.value !== 'quick-add') behind.push(screen.value)
    screen.value = next
    setScreenDepth(behind.length)
  }

  function leave(next: Screen) {
    // While saving, "it is not saved" could not be promised.
    if (entry()?.busy) return
    if (!entry()?.dirty) return show(next)
    focused = document.activeElement
    leavingTo.value = next
  }

  function open(next: Screen) {
    if (screen.value !== 'quick-add') return show(next)
    if (next !== 'quick-add') leave(next)
  }

  function close() {
    leave(previous())
  }

  function keep() {
    leavingTo.value = null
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

  setScreenBack(() => (screen.value === 'quick-add' ? leave(previous()) : show(previous())))
  onMounted(() => setScreenDepth(behind.length))

  return { screen, leavingTo, savedMonth, open, close, keep, discard, saved }
}
