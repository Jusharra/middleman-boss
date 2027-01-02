// The browser side of the editor for websites that are already live.
const HOLE = /\$?\{[^{}<>]*\}/g
export const WRITE_BATCH = 12
export const editKey = (field) => field.places.map(({ file, start }) => `${file}:${start}`).join('|')
export const sectionOf = (field) => ['title', 'description'].includes(field.kind) ? 'search' : 'text'

// What visitors see: each filled-in part, such as {cityName}, is replaced by this page's own value.
export function shown(value, field) {
  const names = field.text.match(HOLE) || []
  const left = names.map((name, index) => ({ name, fill: field.fills[index] ?? '' }))
  return value.replace(HOLE, (name) => {
    const at = left.findIndex((item) => item.name === name)
    return at < 0 ? name : left.splice(at, 1)[0].fill
  })
}

export const keepsHoles = (value, was) => [...(value.match(HOLE) || [])].sort().join() === [...(was.match(HOLE) || [])].sort().join()
export const holesIn = (text) => [...new Set(text.match(HOLE) || [])]

export function editProblem(edit) {
  if (!edit.value.trim()) return 'Text can be changed but not left empty.'
  if (!keepsHoles(edit.value, edit.was)) return `Keep ${holesIn(edit.was).join(' and ') || 'the text free of { }'}${holesIn(edit.was).length ? '. The site fills that in on each page' : ''}.`
  if (/[<>\\]/.test(edit.value)) return 'Leave out <, > and \\.'
  return ''
}

const readable = (part) => part.replace(/([a-z])([A-Z])/g, '$1 $2').replace(/[-_]/g, ' ').toLowerCase()
export const pageName = (path) => path === '/' ? 'Home' : decodeURI(path).replace(/^\/|\/$/g, '').replace(/\.html$/, '').split('/').map((part) => part.replace(/-/g, ' ')).join(' / ')
// A city's own page is the shortest address with its name in it.
export const cityPage = (pages, slug) => pages.filter((path) => path.split('/').includes(slug)).sort((a, b) => a.length - b.length)[0] || `/${slug}/`
export const samePhone = (value) => value.replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '')
export const goodPhone = (value) => /^[2-9]\d{9}$/.test(samePhone(value))
export const prettyPhone = (value) => samePhone(value).replace(/^(\d{3})(\d{3})(\d{4})$/, '($1) $2-$3')

export function fieldLabel({ id, label: given, file }) {
  if (given) return `${pageName(`/${file}`.replace(/index\.html$/, ''))} · ${given}`
  const label = id.split('.').map((part) => /^\d+$/.test(part) ? String(Number(part) + 1) : { q: 'question', a: 'answer', lat: 'latitude', lng: 'longitude' }[part] || readable(part)).join(' ')
  return label[0].toUpperCase() + label.slice(1)
}

export const writeFields = (cities) => cities.fields.filter((field) => field.role === 'write')
export const unwritten = (cities, city) => writeFields(cities).filter((field) => !city.values[field.id]?.trim())
// Under about a page of local words per city, a site's city pages are nearly copies of each other.
export const thinCopy = (cities) => writeFields(cities).reduce((sum, field) => sum + String(field.value).length, 0) < 1500

export function cityProblems(cities, city) {
  const empty = unwritten(cities, city).length
  const facts = city.facts.filter((fact) => !fact.ok).length
  return [
    cities.model.phone && !goodPhone(city.phone) && 'add its phone number',
    empty && `fill in ${empty} empty ${empty === 1 ? 'box' : 'boxes'}`,
    facts && `check ${facts} ${facts === 1 ? 'fact' : 'facts'}`,
  ].filter(Boolean)
}

// For previewing a new city on the model city's page: neighborhoods and regions first, then the city's name and phone.
export function citySwaps(cities, city) {
  const { model } = cities
  const short = writeFields(cities).filter((field) => field.type === 'text' && /[a-z]{3}/i.test(field.value) && field.value.length < 60 && city.values[field.id])
    .filter((field) => !field.file).map((field) => [field.value, city.values[field.id]]).sort((a, b) => b[0].length - a[0].length)
  const phone = [city.phone && model.phone, prettyPhone(city.phone)]
  if (cities.mode === 'pages') {
    // The first town stands for the whole list in the preview. Publishing writes the list out properly.
    const [first, ...others] = cities.towns
    return [...cities.areas.filter((area) => !cities.towns.includes(area)).map((area) => [area, city.name]), ...(first ? [[first, city.areas || city.name]] : []), ...others.map((town) => [town, cities.areas.includes(town) ? city.name : '']), phone].filter(([from]) => from)
  }
  return [...short, [model.name, city.name], [model.state && `, ${model.state}`, `, ${city.state}`], [model.name.toUpperCase(), city.name.toUpperCase()], phone].filter(([from]) => from)
}

// For showing changed numbers and words on the page being edited.
export const detailSwaps = (page, details) => {
  const here = page.path.split('/')[1]
  const mine = page.phones.filter((phone) => phone.city && phone.city === here)
  return [
    ...page.phones.filter((phone) => details.phones[phone.key] && (phone.city ? phone.city === here : !mine.some((item) => item.digits === phone.digits)))
      .filter((phone) => goodPhone(details.phones[phone.key].to))
      .flatMap((phone) => phone.forms.map((form) => {
        const next = [...(/^\+?1/.test(form) ? '1' : ''), ...samePhone(details.phones[phone.key].to)]
        return [form, form.replace(/\d/g, () => next.shift())]
      })),
    ...details.words.map(({ from, to }) => [from, to]),
  ]
}

export const writeRequest = (site, cities, city, fields) => ({
  action: 'write', site, city: city.name, state: city.state, areas: city.areas, notes: city.notes, from: cities.model.name,
  items: fields.map((field) => ({ id: field.id, text: String(field.value) })),
  // Short values written so far, such as neighborhood names, so later text agrees with them.
  decided: writeFields(cities).filter((field) => city.values[field.id] && city.values[field.id].length < 90).slice(0, 80).map((field) => ({ id: field.id, text: city.values[field.id] })),
})

// Runs inside the preview frame: shows edits in place, and reports which words were clicked.
function frameScript() {
  const first = new Map()
  const walker = () => document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  const words = []
  for (const walk = walker(); walk.nextNode();) words.push([walk.currentNode, walk.currentNode.data])
  const tell = (data) => parent.postMessage({ siteEditor: true, ...data }, '*')
  document.querySelectorAll('hq-text').forEach((node) => first.set(node, node.textContent))
  addEventListener('message', (event) => {
    if (event.source !== parent || !event.data || !event.data.texts) return
    const { texts, swaps, selected, jump } = event.data
    const swap = (text) => swaps.reduce((out, [from, to]) => out.split(from).join(to), text)
    for (const [node, text] of words) if (!node.parentElement?.closest('hq-text')) node.data = swap(text)
    for (const [node, text] of first) {
      const next = texts[node.dataset.id]
      const now = next ? swap(next) : swap(text)
      if (node.textContent !== now) node.textContent = now
      node.toggleAttribute('data-edited', now !== text)
      node.toggleAttribute('data-on', node.dataset.id === selected)
    }
    if (jump) document.querySelector(`hq-text[data-id="${CSS.escape(selected)}"]`)?.scrollIntoView({ block: 'center' })
  })
  addEventListener('submit', (event) => event.preventDefault(), true)
  addEventListener('click', (event) => {
    event.preventDefault()
    event.stopPropagation()
    const text = event.target.closest('hq-text') || (event.target.querySelectorAll('hq-text').length === 1 && event.target.querySelector('hq-text'))
    tell(text ? { kind: 'pick', id: text.dataset.id } : { kind: 'locked', text: event.target.textContent.replace(/\s+/g, ' ').trim().slice(0, 200) })
  }, true)
  tell({ kind: 'ready' })
}

const style = 'hq-text{cursor:text}hq-text:hover{outline:2px dashed #d6b36a;outline-offset:3px}hq-text[data-edited]{outline:2px solid #3fae74;outline-offset:3px}hq-text[data-on]{outline:3px solid #d6b36a;outline-offset:3px}'

// The site's own scripts stay off. Only the editor's script may run, and the frame cannot reach HQ.
export function framePage(html) {
  const nonce = crypto.randomUUID()
  const head = `<meta http-equiv="Content-Security-Policy" content="script-src 'nonce-${nonce}'; object-src 'none'; frame-src https:"><style>${style}</style>`
  const script = `<script nonce="${nonce}">(${frameScript})()</script>`
  const withHead = /<head\b[^>]*>/i.test(html) ? html.replace(/<head\b[^>]*>/i, (tag) => tag + head) : head + html
  const end = withHead.toLowerCase().lastIndexOf('</body>')
  return end < 0 ? withHead + script : withHead.slice(0, end) + script + withHead.slice(end)
}
