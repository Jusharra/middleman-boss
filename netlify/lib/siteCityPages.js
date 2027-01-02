// Adds a city to a site made of plain HTML pages. The city gets its own folder with a copy of the home page and every
// service page, in the site's own design. Long text is rewritten for the city; short text has the area's name swapped.
import { slugOf } from './siteCities.js'
import { digitsOf, findPhones, swapNumber } from './siteDetails.js'
import { applyEdits, attribute, readSources, tidy, walkHtml } from './siteSource.js'

const LONG = 90
const MARK = 'hq-city'
const STATES = /^(?:the )?(?:Alabama|Alaska|Arizona|Arkansas|California|Colorado|Connecticut|Delaware|Florida|Georgia|Hawaii|Idaho|Illinois|Indiana|Iowa|Kansas|Kentucky|Louisiana|Maine|Maryland|Massachusetts|Michigan|Minnesota|Mississippi|Missouri|Montana|Nebraska|Nevada|New (?:Hampshire|Jersey|Mexico|York)|(?:North|South) (?:Carolina|Dakota)|Ohio|Oklahoma|Oregon|Pennsylvania|Rhode Island|Tennessee|Texas|Utah|Vermont|Virginia|Washington|West Virginia|Wisconsin|Wyoming)$/
const STATE_NAMES = new RegExp(`\\b(?:${STATES.source.slice(13, -2)})\\b`)
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
const isHtml = (file) => /\.html?$/i.test(file)

const pagesToCopy = (files) => ['index.html', ...Object.keys(files).filter((file) => /^services\/.+\.html?$/i.test(file)).sort()]

// The area the site already names, such as "Dallas-Fort Worth & Houston TX", longest first.
function areaNames(files) {
  const name = "[A-Z][a-z]+(?:[ -][A-Z][A-Za-z]+)*"
  const pattern = new RegExp(`\\b(?:in|across|throughout|serving|serves|near)\\s+((?:the\\s+)?${name}(?:\\s*(?:&|and)\\s*(?:the\\s+)?${name})*(?:,? [A-Z]{2}\\b)?)`, 'g')
  const counts = new Map()
  for (const item of readSources(Object.fromEntries(Object.entries(files).filter(([file]) => isHtml(file)))).items.values()) {
    for (const [, found] of item.text.matchAll(pattern)) counts.set(found, (counts.get(found) || 0) + 1)
  }
  const areas = [...counts].filter(([text, count]) => count >= 3 && !STATES.test(text)).sort((a, b) => b[1] - a[1]).map(([text]) => text)
  // "Dallas-Fort Worth & Greater Houston TX" is also written as Dallas, Fort Worth, DFW, Houston and so on.
  const all = new Set(areas.flatMap((text) => [text, text.replace(/^the /, '')]))
  for (const text of areas) {
    for (const piece of text.split(/\s*(?:&|\band\b)\s*/)) {
      const part = piece.replace(/^the |^Greater /g, '').replace(/,? [A-Z]{2}$| (?:Metroplex|Area|Metro)$/g, '')
      const towns = part.includes('-') ? part.split('-') : []
      const initials = towns.length ? part.split(/[ -]/).map((word) => word[0]).join('') : ''
      for (const place of [part, ...towns, initials.length > 2 && initials]) {
        if (place) for (const form of [place, `Greater ${place}`, `Greater ${place} Area`, `${place} Metroplex`, `${place} Area`, `${place} metro`]) all.add(form)
      }
    }
  }
  return { main: areas[0] || '', all: [...all].filter((text) => text && !STATES.test(text)).sort((a, b) => b.length - a.length) }
}

const areaPattern = (areas, flags, before = '') => new RegExp(`(?<![\\w-])${before}(?:${areas.map(escape).join('|')})(?![\\w-])`, flags)

const swapArea = (text, areas, { name, state }) => {
  if (!areas.length) return text
  const city = escape(name)
  return text.replace(areaPattern(areas, 'gi', '(?:[a-z]+ (?:&|&amp;|and) )?(?:the )?'), (found) => found === found.toUpperCase() && found.length > 4 ? name.toUpperCase() : name)
    .replace(new RegExp(`(${city})(?:(?: (?:&|&amp;|and) |", ?")(?:the )?${city})+`, 'gi'), '$1')
    .replace(new RegExp(`(${city})(?: areas?)?,? (?:TX|${STATES.source.slice(13, -2)})\\b`, 'gi'), `$1, ${state}`)
}

const textOf = (node) => node.nodeName === '#text' ? node.value : (node.childNodes || []).map(textOf).join('')
const plain = (node) => textOf(node).replace(/\s+/g, ' ').trim()

// Lists of towns, such as "Dallas, Fort Worth, Plano", with their heading when the list has one.
function townLists(source, areas) {
  const lists = []
  walkHtml(source, null, (node) => {
    if (!/^[uo]l$/.test(node.tagName)) return
    const towns = node.childNodes.filter((child) => child.tagName === 'li')
    if (towns.length < 3 || !towns.some((town) => areas.includes(plain(town)))) return
    const around = node.parentNode.childNodes.filter((child) => child.tagName)
    const alone = around.length === 2 && /^h\d$/.test(around[0].tagName)
    lists.push({ towns, group: alone ? node.parentNode : node })
  })
  return lists
}

export function findPageCities(files) {
  // A page that a build step fills in is not a finished page, so it can't be copied.
  if (!files['index.html'] || Object.keys(files).some((file) => /\.(?:tsx|jsx)$/i.test(file) || /^build\./.test(file))) return null
  const cities = Object.entries(files).flatMap(([file, source]) => {
    const found = /^([^/]+)\/index\.html$/.exec(file) && new RegExp(`<meta name="${MARK}" content="([^"]+)"`).exec(source)
    return found ? [{ slug: file.split('/')[0], name: found[1] }] : []
  })
  const areas = areaNames(files)
  const mentions = areas.all.length ? areaPattern(areas.all, 'i') : /(?!)/
  const towns = new Set()
  const fields = pagesToCopy(files).flatMap((file) => {
    let headings = 0
    const chosen = []
    const { items } = readSources({ [file]: files[file] })
    const at = new Map([...items.values()].map((item) => [item.start, item]))
    const add = (start, label) => { const item = at.get(start); if (item) chosen.push({ id: `${file}:${item.start}`, type: 'text', role: 'write', value: item.text, file, start: item.start, label }) }
    for (const item of items.values()) if (item.wrap.startsWith('attr')) add(item.start, 'Description')
    townLists(files[file], areas.all).forEach((list) => list.towns.forEach((town) => towns.add(plain(town))))
    walkHtml(files[file], (node, parent) => {
      const text = node.value.trim()
      const local = STATE_NAMES.test(text) || (text.split(/\s+/).length > 5 && mentions.test(text))
      const start = node.sourceCodeLocation && node.sourceCodeLocation.startOffset + node.value.match(/^\s*/)[0].length
      if (parent?.tagName === 'title') add(start, 'Title')
      else if (parent?.tagName === 'h1') add(start, headings++ ? 'Headline, continued' : 'Headline')
      else if (text.length >= LONG || local) add(start, 'Text')
    })
    return chosen
  })
  const phone = findPhones(files, null)[0]
  return { file: '', mode: 'pages', cities, areas: areas.all, towns: [...towns], model: { slug: '', name: areas.main || 'this site', state: '', phone: phone?.shown || '' }, pages: pagesToCopy(files), fields }
}

// The first list of towns becomes the areas given for the new city. Any other list is about somewhere else, so it goes.
function setTowns(source, areas, city) {
  const given = String(city.areas || '').split(/[,;\n]/).map(tidy).filter(Boolean).slice(0, 30)
  const escaped = (given.length ? given : [tidy(city.name)]).map((town) => town.replace(/&/g, '&amp;'))
  const edits = townLists(source, areas).map(({ towns, group }, index) => {
    if (index) return [group.sourceCodeLocation.startOffset, group.sourceCodeLocation.endOffset, '']
    const { startTag } = towns[0].sourceCodeLocation
    return [startTag.startOffset, towns.at(-1).sourceCodeLocation.endOffset, escaped.map((town) => `${source.slice(startTag.startOffset, startTag.endOffset)}${town}</li>`).join('')]
  })
  return edits.sort((a, b) => b[0] - a[0]).reduce((text, [start, end, next]) => text.slice(0, start) + next + text.slice(end), source)
}

// Points links and files at the right place from inside the city's folder.
function moveLinks(source, file, slug, copied, swap, place) {
  const edits = []
  const cityPath = (path) => {
    const plain = path.replace(/^\//, '')
    const match = copied.find((name) => [name, name.replace(/index\.html$/, ''), name.replace(/\.html$/, '')].includes(plain))
    return match ? `/${slug}/${plain}` : path
  }
  const move = (value) => {
    if (!value || /^(?:#|[a-z][a-z\d+.-]*:|\/\/|\$|\{)/i.test(value)) return value
    const url = new URL(value, `https://site.invalid/${file}`)
    return cityPath(url.pathname) + url.search + url.hash
  }
  walkHtml(source, null, (node) => {
    const places = node.sourceCodeLocation?.attrs || {}
    const set = (name, value) => { if (places[name] && value !== attribute(node, name)) edits.push([places[name].startOffset, places[name].endOffset, `${name}="${value.replace(/&/g, '&amp;').replace(/"/g, '&quot;')}"`]) }
    for (const name of ['href', 'src', 'action', 'poster']) {
      const value = attribute(node, name)
      const isOwnAddress = node.tagName === 'link' && attribute(node, 'rel') === 'canonical'
      if (value && !isOwnAddress) set(name, move(value))
    }
    const list = attribute(node, 'srcset')
    if (list) set('srcset', list.split(',').map((item) => { const [address, ...size] = item.trim().split(/\s+/); return [move(address), ...size].join(' ') }).join(', '))
    for (const name of ['alt', 'title', 'placeholder', 'aria-label']) if (attribute(node, name)) set(name, swap(attribute(node, name)))
    if (node.tagName === 'meta' && /^(?:og|twitter):(?:title|description|image:alt)$/.test(attribute(node, 'property') || attribute(node, 'name'))) set('content', swap(attribute(node, 'content') || ''))
    // The copy is its own page, so it must not name the original as the real one.
    const own = (value) => { const url = new URL(value, 'https://site.invalid'); return `${url.origin === 'https://site.invalid' ? '' : url.origin}/${slug}/${file.replace(/index\.html$/, '')}` }
    if (node.tagName === 'link' && attribute(node, 'rel') === 'canonical') set('href', own(attribute(node, 'href')))
    if (node.tagName === 'meta' && attribute(node, 'property') === 'og:url') set('content', own(attribute(node, 'content')))
    // A quote form says which page and city it was sent from.
    if (node.tagName === 'input' && attribute(node, 'type') === 'hidden' && attribute(node, 'name') === 'page') set('value', own('/'))
    if (node.tagName === 'input' && attribute(node, 'type') === 'hidden' && attribute(node, 'name') === 'city') set('value', place)
    // These mark text that a script on the page replaces with the main number and area.
    for (const name of ['data-phone-link', 'data-phone-display', 'data-service-area']) if (places[name]) edits.push([places[name].startOffset, places[name].endOffset, ''])
  })
  return edits.sort((a, b) => b[0] - a[0]).reduce((text, [start, end, next]) => text.slice(0, start) + next + text.slice(end), source)
}

const LINKS = /(<nav class="hq-cities"[^>]*>[\s\S]*?)(<\/nav>)/

// `home` is the home page with any other edits already in it; the copies are made from `files`.
export function addCityPages(files, city, home = files['index.html']) {
  const found = findPageCities(files)
  if (!found) throw new Error('HQ could not copy this site\'s pages.')
  const name = tidy(city.name)
  const state = String(city.state || '').trim().toUpperCase()
  const digits = digitsOf(city.phone)
  if (!slugOf(name) || !/^[A-Z]{2}$/.test(state)) throw new Error('Enter a city and two-letter state.')
  if (found.model.phone && !/^[2-9]\d{9}$/.test(digits)) throw new Error(`Enter a 10-digit phone number for ${name}.`)
  const slug = `${slugOf(name)}-${state.toLowerCase()}`
  if (Object.keys(files).some((file) => file.startsWith(`${slug}/`))) throw new Error(`${name} is already on this site.`)
  const old = digitsOf(found.model.phone)
  const made = {}
  for (const file of found.pages) {
    const written = new Map(found.fields.filter((field) => field.file === file).map((field) => {
      const text = tidy(city.values?.[field.id])
      if (!text) throw new Error(`${name} still has empty text.`)
      if (field.value.length >= LONG && text === tidy(field.value)) throw new Error(`${name} still has the original page's words in it.`)
      return [field.start, text]
    }))
    const edits = []
    const towns = townLists(files[file], found.areas).flatMap((list) => list.towns.map((town) => town.sourceCodeLocation))
    for (const item of readSources({ [file]: files[file] }).items.values()) {
      if (towns.some((town) => item.start > town.startOffset && item.start < town.endOffset)) continue
      const value = written.get(item.start) ?? swapArea(item.text, found.areas, { name, state })
      if (value !== item.text) edits.push({ places: [{ file, start: item.start }], was: item.text, value })
    }
    let page = edits.length ? applyEdits({ [file]: files[file] }, edits)[file] : files[file]
    page = setTowns(page, found.areas, city)
    page = page.replace(/(<script\b[^>]*ld\+json[^>]*>)([\s\S]*?)(<\/script>)/gi, (all, open, body, close) => open + swapArea(body, found.areas, { name, state }).replace(/("addressRegion"\s*:\s*")[^"]*/g, `$1${state}`) + close)
    if (old) page = swapNumber(page, old, digits)
    page = moveLinks(page, file, slug, found.pages, (text) => swapArea(text, found.areas, { name, state }), `${name}, ${state}`).replace(/<head\b[^>]*>/i, (head) => `${head}\n  <meta name="${MARK}" content="${name}, ${state}">`)
    made[`${slug}/${file}`] = page
  }
  const link = `<a href="/${slug}/" style="color:inherit">${name}, ${state}</a>`
  const block = `<nav class="hq-cities" aria-label="Cities we serve" style="text-align:center;padding:1rem;font-size:.9rem">Cities we serve: ${link}</nav>\n`
  const end = home.toLowerCase().lastIndexOf('</footer>')
  const at = end < 0 ? home.toLowerCase().lastIndexOf('</body>') : end
  if (!LINKS.test(home) && at < 0) throw new Error('HQ could not find where to link the new city.')
  made['index.html'] = LINKS.test(home) ? home.replace(LINKS, (all, before, close) => `${before} · ${link}${close}`) : home.slice(0, at) + block + home.slice(at)
  return made
}
