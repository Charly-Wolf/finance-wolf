/* global window, document, localStorage */
// Puts the screens with uncommitted changes first, each frame next to its committed version.
// `window.mockupChanges` comes from `npm run mockups`; without it only the viewer switch works.
const changes = window.mockupChanges ?? { changed: [], added: [], removed: [] }
const figures = changes.figures ?? { carlos: [], daniela: [], added: [] }
const gallery = document.querySelector('main')
const menu = document.querySelector('nav')

function frame(src, label) {
  const box = document.createElement('div')
  const title = document.createElement('small')
  const iframe = document.createElement('iframe')
  title.textContent = label
  iframe.src = src
  box.append(title, iframe)
  return box
}

function mark(section, label) {
  const tag = document.createElement('em')
  tag.textContent = label
  const link = menu.querySelector(`a[href="#${section.id}"]`)
  section.querySelector('h2').append(tag)
  link.append(tag.cloneNode(true))
  return link
}

const marked = []
for (const section of gallery.querySelectorAll('section')) {
  const page = section.dataset.page
  const changed = changes.changed.includes(page)
  if (!changed && !changes.added.includes(page)) continue
  if (changed) {
    for (const figure of section.querySelectorAll('figure')) {
      const iframe = figure.querySelector('iframe')
      const src = iframe.getAttribute('src')
      if (figures.added.includes(src)) {
        const tag = document.createElement('em')
        tag.textContent = 'Nuevo'
        figure.querySelector('figcaption').append(tag)
      }
      const views = ['carlos', 'daniela'].filter((view) => figures[view].includes(src))
      if (views.length === 0) continue
      // index.html shows the pair, or says where to look, according to the viewer.
      figure.dataset.changed = views.join(' ')
      const pair = document.createElement('div')
      pair.className = 'pair'
      const before = frame(`.current/${src}`, 'Actual')
      before.className = 'before'
      pair.append(before, frame(src, 'Nuevo'))
      iframe.replaceWith(pair)
    }
  }
  marked.push({ section, link: mark(section, changed ? 'Cambiado' : 'Nuevo') })
}
for (const page of changes.removed) {
  const section = document.createElement('section')
  section.id = page.replace('.html', '')
  section.innerHTML = '<h2></h2><div class="gallery"><figure></figure></div>'
  section.querySelector('h2').textContent = page
  section.querySelector('figure').append(frame(`.current/${page}`, 'Actual'))
  const link = document.createElement('a')
  link.href = `#${section.id}`
  link.textContent = page
  menu.append(link)
  gallery.append(section)
  marked.push({ section, link: mark(section, 'Borrado') })
}
if (marked.length > 0) {
  const note = document.createElement('p')
  const when = new Date(window.mockupComparedAt).toLocaleString('es')
  note.textContent = `Comparación del ${when}. Para actualizarla: npm run mockups.`
  gallery.prepend(note)
}
gallery.prepend(...marked.map(({ section }) => section))
menu.querySelector('.viewer').after(...marked.map(({ link }) => link))

// Who is looking: frames with `data-views` read it from the hash (states.js).
const storageKey = 'mockup-viewer'
function show(view) {
  for (const iframe of gallery.querySelectorAll('figure[data-views] iframe')) {
    const [page, hash = ''] = iframe.getAttribute('src').split('#')
    const state = hash.replace(/^daniela-?/, '')
    const next = view === 'daniela' ? ['daniela', state].filter(Boolean).join('-') : state
    // An empty "#" keeps the change inside the loaded page, so it does not reload.
    if (next !== hash) iframe.src = `${page}#${next}`
  }
  document.body.classList.toggle('daniela', view === 'daniela')
  for (const button of menu.querySelectorAll('[data-view]')) {
    button.setAttribute('aria-pressed', String(button.dataset.view === view))
  }
}
menu.addEventListener('click', (event) => {
  const view = event.target.closest('[data-view]')?.dataset.view
  if (!view) return
  localStorage.setItem(storageKey, view)
  show(view)
})
show(localStorage.getItem(storageKey) === 'daniela' ? 'daniela' : 'carlos')
