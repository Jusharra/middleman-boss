// Details a website repeats in many places: its phone numbers, its business name, and any words changed "everywhere".
import { findCities } from './siteCities.js'
import { attribute, parseSource, tidy, walkHtml } from './siteSource.js'

const isCode = (file) => /\.(?:js|mjs|cjs|jsx|ts|tsx|json)$/i.test(file)
const escape = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
export const digitsOf = (value) => String(value ?? '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '')
const pretty = (digits) => `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`
const NUMBER = /(?:\+?1[\s.-]?)?(?:\(\d{3}\)|\d{3})[\s.-]*\d{3}[\s.-]*\d{4}(?!\d)/g

// The part of a file that belongs to one city: its entry in the city list, or every file in its own folder.
function cityRanges(files, cities) {
  if (!cities) return []
  return cities.cities.flatMap((city) => cities.file
    ? [{ slug: city.slug, name: city.name, file: cities.file, start: city.start, end: city.end }]
    : Object.keys(files).filter((file) => file.startsWith(`${city.slug}/`)).map((file) => ({ slug: city.slug, name: city.name, file, start: 0, end: Infinity })))
}
const owner = (ranges, file, at) => ranges.find((range) => range.file === file && at >= range.start && at < range.end)

// Numbers the site calls its own: in a tel: link, written as +1, or saved under a name like "phone".
export function findPhones(files, cities = findCities(files)) {
  const ranges = cityRanges(files, cities)
  const found = new Map()
  for (const [file, source] of Object.entries(files)) {
    for (const match of source.matchAll(NUMBER)) {
      if (!/(?:tel:\s*|phone[\w"']{0,12}\s*[:=][^\n]{0,20})$|^$/i.test(source.slice(Math.max(0, match.index - 40), match.index)) && !match[0].startsWith('+1')) continue
      const digits = digitsOf(match[0])
      const city = owner(ranges, file, match.index)
      const key = `${city?.slug || ''}:${digits}`
      if (/^[2-9]\d{9}$/.test(digits) && !/0{7}$/.test(digits) && !found.has(key)) found.set(key, { key, digits, shown: pretty(digits), city: city?.slug || '', label: city?.name || 'Main number' })
    }
  }
  // Each way the number is written, so the preview can show the change too.
  const all = Object.values(files).join('\n').match(NUMBER) || []
  for (const phone of found.values()) phone.forms = [...new Set(all.filter((form) => digitsOf(form) === phone.digits))]
  return [...found.values()].sort((a, b) => a.city.localeCompare(b.city))
}

// Every place that holds words for people: text, labels and search details, but never code, links or class names.
function wordSpans(file, source) {
  const spans = []
  if (!isCode(file)) {
    const attributes = (node) => {
      for (const name of ['alt', 'title', 'aria-label', 'placeholder', 'content', 'value']) {
        const place = node.sourceCodeLocation?.attrs?.[name]
        if (place && !(node.tagName === 'input' && /^hidden$/i.test(attribute(node, 'type') || '')) && !(name === 'value' && node.tagName !== 'input')) spans.push([place.startOffset + name.length, place.endOffset])
      }
      if (node.tagName === 'script' && /ld\+json/i.test(attribute(node, 'type') || '')) for (const child of node.childNodes) spans.push([child.sourceCodeLocation.startOffset, child.sourceCodeLocation.endOffset])
    }
    walkHtml(source, (node) => { const place = node.sourceCodeLocation; if (place) spans.push([place.startOffset, place.endOffset]) }, attributes)
    return spans
  }
  const { tree, shift } = parseSource(file, source)
  const visit = (node) => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) return node.forEach(visit)
    if (/^(?:ImportDeclaration|ExportAllDeclaration|TSLiteralType)$/.test(node.type)) return
    if (node.type === 'ObjectProperty') { if (node.computed) visit(node.key); visit(node.value); return }
    if (node.type === 'JSXAttribute') { if (!/^(?:className|class|href|to|src|id|key|type|name|htmlFor)$/.test(node.name.name)) visit(node.value); return }
    if (node.type === 'StringLiteral') { if (!/^(?:\/|https?:|#|\.)|^[a-z\d]+(?:-[a-z\d]+)+$/.test(node.value)) spans.push([node.start - shift + 1, node.end - shift - 1]); return }
    if (/^(?:TemplateElement|JSXText)$/.test(node.type)) spans.push([node.start - shift, node.end - shift])
    for (const key of Object.keys(node)) if (!/^(?:loc|extra|comments|errors|leadingComments|trailingComments|innerComments)$/.test(key)) visit(node[key])
  }
  visit(tree.program)
  return spans
}

// The same words can be written with an escaped or curly apostrophe, or with &amp;.
const wordPattern = (from) => {
  const body = [...from].map((letter) => ({ "'": "(?:\\\\?'|’|&#x?0*(?:39|27);|&apos;|&rsquo;)", '’': "(?:\\\\?'|’|&#x?0*(?:39|27);|&apos;|&rsquo;)", '&': '(?:&amp;|&)' }[letter] || (/\s/.test(letter) ? '\\s+' : escape(letter)))).join('')
  return new RegExp(`(?<![\\p{L}\\d@/.-])${body}(?![\\p{L}\\d]|[-@]\\w|\\.[a-z])`, 'gu')
}

export function readWords({ from, to }) {
  const old = String(from ?? '').replace(/\s+/g, ' ').trim()
  const next = tidy(to).replace(/'/g, '’')
  if (old.length < 3 || !(/[A-Z@[]/.test(old) || old.includes(' ')) || /[<>{}\\`$]/.test(old)) throw new Error('To change words everywhere, enter a name or at least two words.')
  if (!next || /[{}`$]/.test(next)) throw new Error('Enter plain words to use instead.')
  return { from: old, to: next }
}

function places(file, source, pattern) {
  const found = new Map()
  for (const [from, to] of wordSpans(file, source)) {
    for (const match of source.slice(from, to).matchAll(pattern)) found.set(from + match.index, from + match.index + match[0].length)
  }
  return [...found].sort((a, b) => b[0] - a[0])
}

const eachFile = (files, work) => Object.entries(files).forEach(([file, source]) => { try { work(file, source) } catch { /* HQ leaves a file alone when it cannot read it. */ } })

export function countWords(files, from) {
  let total = 0
  const pattern = wordPattern(from)
  eachFile(files, (file, source) => { total += places(file, source, pattern).length })
  return total
}

export function replaceWords(files, change) {
  const { from, to } = readWords(change)
  const changed = {}
  eachFile(files, (file, source) => {
    const found = places(file, source, wordPattern(from))
    if (!found.length) return
    const next = found.reduce((text, [start, end]) => text.slice(0, start) + to + text.slice(end), source)
    if (isCode(file)) parseSource(file, next)
    changed[file] = next
  })
  if (!Object.keys(changed).length) throw new Error(`HQ could not find “${from}” on this site. Reload the editor.`)
  return changed
}

// Writes the new number in whatever form each place used: (559) 555-0100, 559-555-0100 or +15595550100.
export const swapNumber = (source, from, to, allowed = () => true) => source.replace(NUMBER, (match, at) => {
  if (digitsOf(match) !== from || !allowed(at)) return match
  const next = [...(/^\+?1/.test(match) ? `1${to}` : to)]
  return match.replace(/\d/g, () => next.shift())
})

export function replacePhone(files, { from, to, city = '' }, cities = findCities(files)) {
  const next = digitsOf(to)
  if (!/^[2-9]\d{9}$/.test(next)) throw new Error('Enter a 10-digit phone number.')
  const ranges = cityRanges(files, cities)
  const changed = {}
  for (const [file, source] of Object.entries(files)) {
    const after = swapNumber(source, from, next, (at) => (owner(ranges, file, at)?.slug || '') === city)
    if (after !== source) changed[file] = after
  }
  if (!Object.keys(changed).length) throw new Error(`HQ could not find ${pretty(from)} on this site. Reload the editor.`)
  return changed
}

// The name can sit on the page, in its search details and in a settings file, sometimes spelled differently.
export function findNames(files, html) {
  const names = new Map()
  // A page title can also hold a slogan, so a name from there ranks last.
  const add = (value, sure = true) => { const name = String(value || '').replace(/\s+/g, ' ').trim(); if (name.length > 2 && name.length < 60) names.set(name, sure || names.get(name) || false) }
  for (const [file, source] of Object.entries(files)) {
    if (isCode(file)) for (const [, , name] of source.matchAll(/["']?\b(?:businessName|brandName|brand|siteName|site_name|SITE_NAME|BRAND)["']?\s*[:=]\s*(["'])((?:\\.|(?!\1)[^\\\n])*)\1/g)) add(name.replace(/\\(.)/g, '$1'))
  }
  walkHtml(html, (node, parent) => {
    if (parent?.tagName === 'title') { const parts = node.value.split(/ [|–—] /); if (parts.length > 1) { add(parts[0], false); add(parts.at(-1), false) } }
    if (parent?.attrs?.some((item) => item.name === 'data-business-name')) add(node.value)
  }, (node) => {
    if (node.tagName === 'meta' && attribute(node, 'property') === 'og:site_name') add(attribute(node, 'content'))
    if (node.tagName === 'script' && /ld\+json/i.test(attribute(node, 'type') || '')) {
      try { for (const item of [JSON.parse(node.childNodes[0].value)].flat().flatMap((value) => value['@graph'] || value)) if (/Business|Organization|WebSite|Service|Contractor|Plumber/.test(item['@type'])) add(item.name) } catch { /* not readable */ }
    }
  })
  const counted = [...names].map(([name, sure]) => { try { readWords({ from: name, to: 'Any name' }); return { name, sure, count: countWords(files, name) } } catch { return { name, sure, count: 0 } } }).filter((item) => item.count)
  return counted.sort((a, b) => b.sure - a.sure || b.count - a.count).slice(0, 4).map(({ name, count }) => ({ name, count }))
}
