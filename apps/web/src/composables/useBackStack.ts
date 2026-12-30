import { onMounted, onUnmounted } from 'vue'

/**
 * What the back gesture closes: the newest open sheet first, then the screens left behind. The
 * browser holds one history entry for each, so that "back" reaches the app and does not leave it.
 */
const sheets: (() => void)[] = []
let screens = 0
let onScreenBack: () => void = () => {}
// A reload keeps the entries it happened on.
let entries: number = history.state?.level ?? 0
/** Our own `history.go()` calls that have not reported yet. */
let ignored = 0
let scheduled = false

function sync() {
  scheduled = false
  // Until it reports, the position in the history is not the new one.
  if (ignored) return
  const wanted = screens + sheets.length
  while (entries < wanted) history.pushState({ level: ++entries }, '')
  if (entries > wanted) {
    ignored += 1
    history.go(wanted - entries)
    entries = wanted
  }
}

/** Once per turn: a sheet that replaces another one changes nothing. */
function schedule() {
  if (scheduled) return
  scheduled = true
  queueMicrotask(sync)
}

async function onPopState(event: PopStateEvent) {
  if (ignored) {
    ignored -= 1
    return schedule()
  }
  const level: number = event.state?.level ?? 0
  // Going forward opens nothing again: step back to where the app is.
  const forward = level > entries
  entries = level
  if (forward) return schedule()
  const top = sheets.at(-1)
  if (top) top()
  else if (screens) onScreenBack()
  // Whatever refused to close gets its entry back.
  await Promise.resolve()
  schedule()
}

window.addEventListener('popstate', (event) => void onPopState(event))

export function setScreenBack(back: () => void) {
  onScreenBack = back
}

export function setScreenDepth(depth: number) {
  screens = depth
  schedule()
}

/** For a sheet: `close` may refuse, and then the sheet stays. */
export function useBackClose(close: () => void) {
  onMounted(() => {
    sheets.push(close)
    schedule()
  })
  onUnmounted(() => {
    const index = sheets.lastIndexOf(close)
    if (index >= 0) sheets.splice(index, 1)
    schedule()
  })
}

/** For tests: forgets what earlier ones left open. */
export function resetBackStack() {
  sheets.length = 0
  screens = 0
  entries = history.state?.level ?? 0
  ignored = 0
  scheduled = false
}
