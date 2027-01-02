// The browser side of the editor for websites that are already live.
import { SOCIALS, socialList, socialProblem } from './social.js'
import { placeMenu } from './menus.js'
const HOLE = /\$?\{[^{}<>]*\}/g
export const WRITE_BATCH = 12
export const editKey = (field) => field.places.map(({ file, start }) => `${file}:${start}`).join('|')
// Which texts a section shows. Homepage and Page content show every text on the page.
export const inSection = (field, section) => {
  const search = ['title', 'description'].includes(field.kind)
  if (section === 'search') return search
  return !search && (['homepage', 'content'].includes(section) || field.zone === { faq: 'faq', proof: 'proof', calls: 'calls' }[section])
}

const PLAIN_PAGE = /^(?:about|contact|privacy|terms|thank|blog|news|faq|reviews?|gallery|quote|404|locations?|areas?|cities|service-areas?)/i
// Service pages: the ones in a services folder, or else every page that is not a city or a page every site has.
export function servicePages(pages, cities) {
  const places = new Set([...(cities?.cities || []).map((item) => item.slug), cities?.model?.slug].filter(Boolean))
  const mine = pages.filter((path) => path !== '/' && !path.split('/').some((part) => places.has(part)))
  const filed = mine.filter((path) => /(?:^|\/)services?\/[^/]/i.test(path))
  return filed.length ? filed : mine.filter((path) => !PLAIN_PAGE.test(path.slice(1)))
}

const channels = (hex) => [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16))
export const colorPairs = (colors) => Object.entries(colors).map(([from, to]) => [channels(from), channels(to)])

// Makes a chosen photo small enough for the web, in the format the site's file already has.
export async function webPhoto(file, mime) {
  if (!/^image\/(?:png|jpeg|webp)$/.test(file?.type || '')) throw new Error('Choose a PNG, JPEG or WebP photo.')
  const bitmap = await createImageBitmap(file).catch(() => { throw new Error('HQ could not read this photo. Choose another one.') })
  for (const [size, quality] of [[1600, 0.85], [1200, 0.8], [900, 0.75], [600, 0.7]]) {
    const scale = Math.min(1, size / Math.max(bitmap.width, bitmap.height))
    const canvas = Object.assign(document.createElement('canvas'), { width: Math.max(1, Math.round(bitmap.width * scale)), height: Math.max(1, Math.round(bitmap.height * scale)) })
    const draw = canvas.getContext('2d')
    if (mime === 'image/jpeg') { draw.fillStyle = '#fff'; draw.fillRect(0, 0, canvas.width, canvas.height) }
    draw.drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    const data = canvas.toDataURL(mime, quality)
    if (data.startsWith(`data:${mime};`) && data.length < 1_400_000) return data
  }
  throw new Error('This photo is too large for its place on the site. Choose a smaller one.')
}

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

// The business details as they will be once published, and what is still wrong with them.
export function napOf(page, { nap, phones, words }, siteName) {
  const main = page.phones.find((phone) => !phone.city)
  const brand = page.names[0]?.name
  return { name: (words.find((item) => item.from === brand)?.to ?? brand ?? nap?.name ?? siteName).trim(), phone: main ? phones[main.key]?.to ?? main.shown : nap?.phone ?? page.nap.phone, address: nap?.address ?? page.nap.address, email: nap?.email ?? page.nap.email, ...Object.fromEntries(SOCIALS.map(({ key }) => [key, nap?.[key] ?? page.nap[key] ?? ''])) }
}
export const napProblem = (nap, page) => !nap.name ? 'Add the business name.' : nap.phone && !goodPhone(nap.phone) ? 'Enter a 10-digit phone number.'
  : page.nap.email && !nap.email.trim() ? 'The email can be changed but not removed here.' : nap.email.trim() && !/^[^\s@]+@[^\s@]+\.[a-z]{2,}$/i.test(nap.email.trim()) ? 'Enter a full email address.'
  : SOCIALS.filter(({ key }) => page.nap.ownSocial?.includes(key) && !nap[key].trim()).map(({ name }) => `The ${name} link can be changed but not removed here.`)[0] || socialProblem(nap)
// The names HQ will add to the block. Links the design has already are not shown twice.
export const napSocial = (nap, page) => socialList(nap).filter(({ key }) => !page.nap.ownSocial?.includes(key)).map(({ name }) => name).join(' · ')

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
function frameScript(showIn) {
  const first = new Map()
  const walker = () => document.createTreeWalker(document.body, NodeFilter.SHOW_TEXT)
  const words = []
  for (const walk = walker(); walk.nextNode();) words.push([walk.currentNode, walk.currentNode.data])
  const shots = new Map()
  const looks = new Map()
  const PARTS = ['color', 'background-color', 'background-image', 'border-top-color', 'border-right-color', 'border-bottom-color', 'border-left-color', 'fill']
  // Compares what the browser really shows, so it works however the site sets its colors.
  const paint = (pairs) => {
    if (!pairs.length && !looks.size) return
    if (!looks.size) document.querySelectorAll('html, body, body *').forEach((node) => { const now = getComputedStyle(node); looks.set(node, PARTS.map((part) => [part, now.getPropertyValue(part), node.style.getPropertyValue(part)])) })
    for (const [node, parts] of looks) for (const [part, was, own] of parts) {
      const next = was.replace(/rgba?\((\d+), (\d+), (\d+)/g, (all, r, g, b) => {
        const pair = pairs.find(([from]) => from[0] === +r && from[1] === +g && from[2] === +b)
        return pair ? all.replace(/\d+, \d+, \d+/, pair[1].join(', ')) : all
      })
      if (next !== was) node.style.setProperty(part, next, 'important')
      else if (own) node.style.setProperty(part, own)
      else node.style.removeProperty(part)
    }
  }
  // Shows the address and email where publishing puts them: the last footer, and the end of the Contact page.
  const naps = new Map([...document.querySelectorAll('[data-hq-nap]')].map((node) => [node, node.cloneNode(true)]))
  let added = []
  const showNap = (nap) => {
    added.forEach((node) => node.remove())
    added = []
    const make = (key, value, tag = 'span') => { const node = document.createElement(tag); node.dataset.nap = key; node.style.whiteSpace = 'pre-line'; node.textContent = value; return node }
    for (const [node, was] of naps) {
      for (const key of ['address', 'email', 'social']) {
        const old = node.querySelector(`[data-nap=${key}]`)
        const first = was.querySelector(`[data-nap=${key}]`)
        const value = nap ? nap[key] : first ? null : ''
        if (value === null) { if (old && old.dataset.changed) old.replaceWith(first.cloneNode(true)); continue }
        if (!value) { if (old) { old.textContent = ''; old.dataset.changed = '1' } continue }
        const next = make(key, value)
        next.dataset.changed = '1'
        if (old) old.replaceWith(next)
        else if (key !== 'email' || nap.newEmail) { const name = node.querySelector('[data-nap=name]'); next.style.display = 'block'; if (key === 'address' && name) name.after(next); else node.append(next) }
      }
    }
    if (!nap || naps.size || (!nap.address && !nap.newEmail && !nap.newPhone && !nap.social)) return
    const foot = [...document.querySelectorAll('footer')].filter((node) => !node.closest('article, blockquote, figure')).at(-1) || document.body
    const main = nap.contact && /contact/i.test(nap.path) && (document.querySelector('main') || (foot !== document.body && foot.previousElementSibling))
    for (const spot of [foot, main].filter(Boolean)) {
      const box = document.createElement('address')
      box.style.cssText = 'font-style:normal;line-height:1.6;padding:16px;text-align:center;flex-basis:100%;grid-column:1/-1;outline:2px solid #3fae74'
      const parts = [make('name', nap.name, 'strong'), nap.address && make('address', nap.address), nap.phone && !spot.querySelector('a[href^="tel:"]') && make('phone', nap.phone), nap.email && !spot.querySelector('a[href^="mailto:"]') && make('email', nap.email), nap.social && make('social', nap.social)].filter(Boolean)
      parts.forEach((node, index) => box.append(...(index ? [document.createElement('br')] : []), node))
      spot.append(box)
      added.push(box)
    }
  }
  // Reviews and jobs, where publishing puts them: in their old place, or above the footer.
  const proofs = [...document.querySelectorAll('[data-hq-box=proof], [data-hq-proof]')].filter((node) => !node.parentElement.closest('[data-hq-box=proof]')).map((node) => [node, node.style.display])
  let proofBox = null
  let proofNow = ''
  const showProof = (html) => {
    if (html === proofNow) return
    proofNow = html
    proofs.forEach(([node, was]) => { node.style.display = html === null ? was : 'none' })
    proofBox?.remove()
    proofBox = null
    if (!html) return
    proofBox = document.createElement('div')
    proofBox.innerHTML = html
    const foot = [...document.querySelectorAll('footer')].filter((node) => !node.closest('article, blockquote, figure')).at(-1)
    const spot = proofs[0]?.[0] || foot
    if (spot) spot.before(proofBox)
    else (document.querySelector('main') || document.body).append(proofBox)
  }
  // The menu: one made here is swapped in place, any other is covered by the new one.
  const ownMenu = document.querySelector('[data-hq-menu]')
  const firstMenu = ownMenu?.innerHTML
  const firstLook = ownMenu?.className
  let menuNow = null
  const showMenu = (html) => {
    if (html === menuNow) return
    menuNow = html
    if (!ownMenu) return showIn(html)
    const next = html && new DOMParser().parseFromString(html, 'text/html').querySelector('[data-hq-menu]')
    ownMenu.innerHTML = next ? next.innerHTML : firstMenu
    ownMenu.className = next ? next.className : firstLook
  }
  addEventListener('resize', () => { if (!ownMenu && menuNow) showIn(menuNow) })
  addEventListener('input', (event) => event.target.closest('.hq-slide')?.style.setProperty('--at', `${event.target.value}%`))
  const tell = (data) => parent.postMessage({ siteEditor: true, ...data }, '*')
  document.querySelectorAll('hq-text').forEach((node) => first.set(node, node.textContent))
  addEventListener('message', (event) => {
    if (event.source !== parent || !event.data || !event.data.texts) return
    const { texts, swaps, selected, jump, colors, photos, nap, proof = null, menu = null, showing } = event.data
    showMenu(menu)
    showNap(nap)
    showProof(proof)
    if (showing) (proofBox || proofs[0]?.[0])?.scrollIntoView({ block: 'center' })
    const swap = (text) => swaps.reduce((out, [from, to]) => out.split(from).join(to), text)
    for (const [node, text] of words) if (!node.parentElement?.closest('hq-text')) node.data = swap(text)
    for (const [node, text] of first) {
      const next = texts[node.dataset.id]
      const now = next ? swap(next) : swap(text)
      if (node.textContent !== now) node.textContent = now
      node.toggleAttribute('data-edited', now !== text)
      node.toggleAttribute('data-on', node.dataset.id === selected)
    }
    paint(colors)
    document.querySelectorAll('[data-hq-photo]').forEach((node) => {
      if (!shots.has(node)) shots.set(node, [node.getAttribute('src'), node.getAttribute('srcset')])
      const [src, set] = shots.get(node)
      const next = photos[node.dataset.hqPhoto]
      node.setAttribute('src', next || src)
      if (next || set === null) node.removeAttribute('srcset')
      else node.setAttribute('srcset', set)
      node.parentElement.tagName === 'PICTURE' && node.parentElement.querySelectorAll('source').forEach((item) => next && item.remove())
    })
    if (jump) document.querySelector(`hq-text[data-id="${CSS.escape(selected)}"]`)?.scrollIntoView({ block: 'center' })
  })
  addEventListener('submit', (event) => event.preventDefault(), true)
  addEventListener('click', (event) => {
    if (event.target.closest('.hq-flip, .hq-slide, .hq-menu summary')) return
    event.preventDefault()
    event.stopPropagation()
    const photo = event.target.closest('[data-hq-photo]')
    if (photo) return tell({ kind: 'photo', id: photo.dataset.hqPhoto })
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
  const script = `<script nonce="${nonce}">(${frameScript})(${placeMenu})</script>`
  const withHead = /<head\b[^>]*>/i.test(html) ? html.replace(/<head\b[^>]*>/i, (tag) => tag + head) : head + html
  const end = withHead.toLowerCase().lastIndexOf('</body>')
  return end < 0 ? withHead + script : withHead.slice(0, end) + script + withHead.slice(end)
}
