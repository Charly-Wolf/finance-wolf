/* global location, document, addEventListener */
// Mockup states: page.html#name. data-show="a b" is visible only in those states, data-hide="a b"
// everywhere else. With no hash the state is "base". "#daniela" and "#daniela-name" are the same
// screens seen by Daniela, and her links stay in her view.
function current() {
  const hash = location.hash.slice(1)
  const daniela = /^daniela(-|$)/.test(hash)
  return { daniela, state: (daniela ? hash.replace(/^daniela-?/, '') : hash) || 'base' }
}
function applyState() {
  const { daniela, state } = current()
  const matches = (names) => names.includes(state) || (daniela && names.includes('daniela'))
  for (const el of document.querySelectorAll('[data-show], [data-hide]')) {
    const show = el.dataset.show?.split(' ')
    const hide = el.dataset.hide?.split(' ')
    el.hidden = (show && !matches(show)) || (hide ? matches(hide) : false)
  }
  // A card is blurred in the state of data-veil, or in every state but that of data-unveil.
  for (const el of document.querySelectorAll('[data-veil], [data-unveil]')) {
    const { veil, unveil } = el.dataset
    el.classList.toggle('veiled', veil ? state === veil : state !== unveil)
  }
  // data-open="a": a fold that starts open in that state.
  for (const el of document.querySelectorAll('[data-open]')) {
    el.open = el.dataset.open.split(' ').includes(state)
  }
}
addEventListener('hashchange', applyState)
document.addEventListener('click', (event) => {
  const href = event.target.closest('a')?.getAttribute('href')
  if (!current().daniela || !href?.startsWith('#') || href.startsWith('#daniela')) return
  event.preventDefault()
  location.hash = href === '#' ? 'daniela' : `daniela-${href.slice(1)}`
})
applyState()
