/* global location, document, addEventListener */
// The gallery (`npm run mockups`) says which elements of this screen to box. Messages, because
// pages opened from disk cannot reach into each other.
let boxed = []
addEventListener('message', (event) => {
  const marks = event.data?.mockupMarks
  if (!marks) return
  for (const element of boxed) element.style.outline = element.style.outlineOffset = ''
  // A link inside the frame may have led to another screen.
  boxed = location.pathname.endsWith(`/${marks.page}`)
    ? marks.paths.flatMap((path) => document.querySelector(path) ?? [])
    : []
  for (const element of boxed) {
    element.style.outline = '3px dashed #e11d48'
    element.style.outlineOffset = '-1px'
  }
})
