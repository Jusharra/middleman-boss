// Finds where each piece of text on a website lives in its GitHub repo, and rewrites only that text.
// Nothing here needs to know how a site is built: text on the live page is matched to the source that holds it.
import { parse as parseCode } from '@babel/parser'
import { parse as parseHtml } from 'parse5'

const CODE = /\.(?:js|mjs|cjs|jsx|ts|tsx|json)$/i
const SKIP = /(?:^|\/)(?:node_modules|dist|build|preview|coverage|netlify|supabase|scripts|tests?|__tests__|\.[^/]+)\/|(?:^|\/)(?:package(?:-lock)?|tsconfig[^/]*|components|deno)\.json$|\.(?:config|test|spec|d)\.[a-z]+$|\.min\.js$/i
export const isSource = (path, size = 0) => size <= 400_000 && !SKIP.test(path) && (CODE.test(path) || /\.html?$/i.test(path))

// {cityName}, ${city.name} and {city.name}: filled in by the site, kept as they are by the editor.
const HOLE = /\$?\{[^{}<>]*\}/g
export const holes = (text) => text.match(HOLE) || []
const squash = (text) => text.replace(/\s+/g, ' ').trim()
const PHONE = /(?:\+?1[\s.-]?)?\(?\d{3}\)?[\s.-]?\d{3}[\s.-]?\d{4}/
const words = (text) => /[a-z]{2}/i.test(text.replace(HOLE, ''))

const entities = { amp: '&', lt: '<', gt: '>', quot: '"', apos: "'", nbsp: '\u00a0', mdash: '—', ndash: '–', rsquo: '’', lsquo: '‘', rdquo: '”', ldquo: '“', hellip: '…', copy: '©', middot: '·', bull: '•', rarr: '→', larr: '←', times: '×', trade: '™', reg: '®', check: '✓', starf: '★' }
const unescapeHtml = (text) => text.replace(/&(?:#(\d+)|#x([\da-f]+)|(\w+));/gi, (all, dec, hex, name) => (
  dec ? String.fromCodePoint(Number(dec)) : hex ? String.fromCodePoint(parseInt(hex, 16)) : entities[name] ?? all))

const hash = (text) => { let h = 5381; for (const c of text) h = (h * 33 ^ c.charCodeAt(0)) >>> 0; return h.toString(36) }

// Source text between start and end, before any decoding, is `raw`. `wrap` says how it is written there.
function piece(file, source, start, end, wrap, decode, scope) {
  const raw = source.slice(start, end)
  const lead = raw.match(/^\s*/)[0].length
  const tail = raw.slice(lead).match(/\s*$/)[0].length
  const text = decode(raw.slice(lead, raw.length - tail))
  return { file, start: start + lead, end: end - tail, raw: raw.slice(lead, raw.length - tail), text: squash(text), wrap, scope }
}

// Strings can hold markup, such as "Repair in <em>{cityName}</em>". Each run of text between tags is its own piece.
function pieces(file, source, start, end, wrap, decode, scope) {
  const raw = source.slice(start, end)
  const isMarkup = /<\/?[a-z][^>]*>/i.test(raw)
  if (!isMarkup) return [piece(file, source, start, end, wrap, decode, scope)]
  const found = []
  let from = 0
  let hidden = ''
  for (const tag of raw.matchAll(/<(\/?)([a-z][a-z0-9-]*)(?:"[^"]*"|'[^']*'|\$\{[^{}]*\}|[^>"'])*>/gi)) {
    if (!hidden) found.push([from, tag.index])
    if (/^(?:script|style|svg)$/i.test(tag[2])) hidden = tag[1] ? '' : tag[2]
    from = tag.index + tag[0].length
  }
  if (!hidden) found.push([from, raw.length])
  return found.filter(([a, b]) => raw.slice(a, b).trim())
    .map(([a, b]) => piece(file, source, start + a, start + b, `${wrap}+html`, (text) => unescapeHtml(decode(text)), scope))
}

const decodeString = (raw) => { try { return JSON.parse(`"${raw.replace(/\\'/g, "'").replace(/\\`/g, '`').replace(/\\\$/g, '$').replace(/(^|[^\\])((?:\\\\)*)"/g, '$1$2\\"').replace(/\n/g, '\\n').replace(/\r/g, '').replace(/\t/g, '\\t').replace(/\\x([\da-f]{2})/gi, '\\u00$1')}"`) } catch { return raw } }

const CITY_LIST = /(?:^|\/)cities\.[a-z]+$/i

export function parseSource(file, source) {
  const json = /\.json$/i.test(file)
  const prefix = json ? '(' : ''
  const tree = parseCode(prefix + source + (json ? ')' : ''), {
    sourceType: 'unambiguous', errorRecovery: false, allowReturnOutsideFunction: true,
    plugins: [/\.tsx?$/i.test(file) && 'typescript', !/\.ts$/i.test(file) && 'jsx'].filter(Boolean),
  })
  return { tree, shift: prefix.length }
}

function readCode(file, source) {
  const { tree, shift } = parseSource(file, source)
  const found = []
  const blocked = new Set()
  const block = (node) => { if (node?.type === 'StringLiteral') blocked.add(squash(node.value)) }
  const visit = (node, scope) => {
    if (!node || typeof node.type !== 'string') return
    const at = (add = 0) => [node.start - shift + add, node.end - shift - add]
    switch (node.type) {
      case 'ImportDeclaration': case 'ExportAllDeclaration': case 'TSLiteralType': return
      case 'StringLiteral': { const [a, b] = at(1); found.push(...pieces(file, source, a, b, source[a - 1], decodeString, scope)); return }
      case 'JSXElement': case 'JSXFragment': {
        visit(node.openingElement, scope)
        // "Repair in {city.name}" is one text on the page, so words and simple values next to each other stay together.
        let run = []
        const end = () => {
          const [from, to] = run.length ? [run[0].start - shift, run.at(-1).end - shift] : [0, 0]
          if (run.some((child) => child.type === 'JSXText' && child.value.trim())) found.push(piece(file, source, from, to, 'jsx', unescapeHtml, scope))
          run = []
        }
        for (const child of node.children) {
          const simple = child.type === 'JSXExpressionContainer' && child.expression.type !== 'StringLiteral' && !/[`'"{}<?]/.test(source.slice(child.start - shift + 1, child.end - shift - 1))
          if (child.type === 'JSXText' || simple) run.push(child)
          else { end(); visit(child, scope) }
        }
        end()
        return
      }
      case 'JSXText': { const [a, b] = at(); if (source.slice(a, b).trim()) found.push(piece(file, source, a, b, 'jsx', unescapeHtml, scope)); return }
      case 'JSXAttribute': if (node.value?.type === 'StringLiteral') return; break
      case 'TemplateLiteral': {
        const [a, b] = at(1)
        // Code inside ${...} that holds its own text is read by itself below, not as part of this text.
        const nested = node.expressions.map((child) => [child.start - shift, child.end - shift]).filter(([from, to]) => /[`'"{}<?]/.test(source.slice(from, to)))
        found.push(...pieces(file, source, a, b, '`', decodeString, scope).filter((item) => !nested.some(([from, to]) => item.start < to + 1 && item.end > from - 2)))
        node.expressions.forEach((child) => visit(child, scope))
        return
      }
      case 'BinaryExpression': if (/==/.test(node.operator)) { block(node.left); block(node.right) } break
      case 'SwitchCase': block(node.test); break
      case 'ObjectExpression': {
        const slug = node.properties.find((item) => item.key && (item.key.name || item.key.value) === 'slug' && item.value?.type === 'StringLiteral')
        if (slug) scope = slug.value.value
        for (const item of node.properties) {
          const key = item.key && (item.key.name || item.key.value)
          block(item.key)
          // Ids, links and settings are never page copy, even when they look like it.
          // A city's name is also in its web address, so it is not changed as loose text.
          if (CITY_LIST.test(file) && /^(?:name|cityName|city)$/.test(key)) { block(item.value); continue }
          if (/^(?:id|slug|key|icon|art|href|url|path|src|image|photo|category|siteUrl|requestValue|value|type|name_?key)$/i.test(key || '') && item.value?.type === 'StringLiteral') { block(item.value); continue }
          visit(item.value || item.argument || item.body, scope)
        }
        return
      }
    }
    for (const key of Object.keys(node)) {
      if (/^(?:loc|start|end|extra|type|leadingComments|trailingComments|innerComments|errors|comments|typeAnnotation|typeParameters)$/.test(key)) continue
      const child = node[key]
      if (Array.isArray(child)) child.forEach((item) => visit(item, scope))
      else if (child && typeof child === 'object') visit(child, scope)
    }
  }
  visit(tree.program, '')
  return { found, blocked }
}

const HIDDEN = new Set(['script', 'style', 'noscript', 'svg', 'option', 'template', 'textarea', 'iframe'])

export const attribute = (node, name) => node.attrs?.find((item) => item.name === name)?.value

export function walkHtml(html, onText, onElement) {
  const visit = (node, parent) => {
    if (node.nodeName === '#text') return onText?.(node, parent)
    if (node.tagName) onElement?.(node)
    if (HIDDEN.has(node.tagName)) return
    node.childNodes?.forEach((child) => visit(child, node))
  }
  visit(parseHtml(html, { sourceCodeLocationInfo: true }), null)
}

function readHtml(file, source) {
  const found = []
  walkHtml(source, (node) => {
    const place = node.sourceCodeLocation
    if (place && node.value.trim()) found.push(piece(file, source, place.startOffset, place.endOffset, 'html', unescapeHtml, file))
  }, (node) => {
    if (node.tagName !== 'meta' || attribute(node, 'name') !== 'description') return
    const place = node.sourceCodeLocation?.attrs?.content
    const match = place && /^content\s*=\s*(["'])/i.exec(source.slice(place.startOffset, place.endOffset))
    if (match) found.push(piece(file, source, place.startOffset + match[0].length, place.endOffset - 1, `attr${match[1]}`, unescapeHtml, file))
  })
  return { found, blocked: new Set() }
}

// Every editable piece of text in a repo. `files` is { path: source }.
export function readSources(files) {
  const found = []
  const blocked = new Set()
  for (const [file, source] of Object.entries(files)) {
    let read
    try { read = CODE.test(file) ? readCode(file, source) : readHtml(file, source) } catch { continue }
    for (const item of read.found) if (words(item.text) && !PHONE.test(item.text)) found.push(item)
    read.blocked.forEach((text) => blocked.add(text))
  }
  const plain = new Map()
  const filled = []
  for (const item of found) {
    item.id = `${hash(item.file)}-${item.start.toString(36)}`
    if (!holes(item.text).length) {
      if (!blocked.has(item.text)) plain.set(item.text, [...(plain.get(item.text) || []), item])
      continue
    }
    const fixed = item.text.replace(HOLE, '')
    if (fixed.replace(/[^a-z0-9]/gi, '').length < 6) continue
    const pattern = item.text.split(HOLE).map((part) => part.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')).join('(.*?)')
    filled.push({ item, size: fixed.length, match: new RegExp(`^${pattern}$`) })
  }
  return { plain, filled: filled.sort((a, b) => b.size - a.size), items: new Map(found.map((item) => [item.id, item])) }
}

const isHtml = (file) => /\.html?$/i.test(file)

// Two cities can share a sentence. The page address says which city's copy is on this page.
function onThisPage(options, path) {
  const parts = path.split('/').filter(Boolean)
  const shared = options.filter((item) => !isHtml(item.file))
  const fits = shared.filter((item) => !item.scope || parts.includes(item.scope))
  const own = fits.filter((item) => parts.includes(item.scope))
  return own.length ? own : fits.length ? fits : shared
}

// Words used in several places are changed together, unless they look like a setting in the site's code.
const together = (items, text) => items.length === 1 || (items.length <= 30 && (text.includes(' ') || /^[A-Z]/.test(text)))

// `nth` counts earlier uses of the same words on a page that is its own source file.
export function findSource(index, text, path, { file = '', nth = 0, kind = 'text' } = {}) {
  const shown = squash(text)
  if (!words(shown) || PHONE.test(shown)) return null
  // A page's title is set apart from its visible words, so it never comes from the page's markup.
  const allowed = (item) => kind !== 'title' || item.wrap !== 'jsx'
  const exact = (index.plain.get(shown) || []).filter(allowed)
  const here = exact.filter((item) => file && item.file === file && item.wrap.startsWith('attr') === (kind === 'description'))
  // Some pages repeat their words in a script that fills them in again, so that copy changes too.
  const scripts = exact.filter((item) => !isHtml(item.file) && shown.includes(' ') && (!item.scope || path.split('/').includes(item.scope)))
  if (here.length) return here[nth] ? { items: [here[nth], ...scripts.slice(0, 5)], fills: [] } : null
  const items = onThisPage(exact, path)
  if (items.length) return together(items, shown) ? { items, fills: [] } : null
  const close = []
  for (const option of index.filled) {
    if (close.length && option.size < close[0].size) break
    const match = option.match.exec(shown)
    if (match && allowed(option.item) && !(kind === 'title' && match.slice(1).some((fill) => fill.includes(' | ')))) close.push({ ...option, fills: match.slice(1) })
  }
  const kept = onThisPage(close.map((option) => option.item), path)
  const same = kept.every((item) => item.text === kept[0].text)
  if (kept.length && same && together(kept, kept[0].text)) return { items: kept, fills: close.find((option) => option.item === kept[0]).fills }
  // Many sites add " | Site name" to each title by themselves.
  const cut = kind === 'title' ? shown.lastIndexOf(' | ') : -1
  return cut > 0 ? findSource(index, shown.slice(0, cut), path, { file, nth, kind }) : null
}

const escapeText = (text) => text.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;')
export const quoteFor = (text, quote) => JSON.stringify(text).slice(1, -1).replace(/\\"/g, quote === '"' ? '\\"' : '"')
  .replace(/'/g, quote === "'" ? "\\'" : "'").replace(/`/g, quote === '`' ? '\\`' : '`')

// Writes new text the way its file needs it, leaving the filled-in parts untouched.
function encode(item, value) {
  const [quote, markup] = item.wrap.split('+')
  const plainText = (text) => {
    if (quote === 'html') return escapeText(text)
    if (quote.startsWith('attr')) return escapeText(text).replace(/"/g, '&quot;').replace(/'/g, '&#39;')
    if (quote === 'jsx') return escapeText(text).replace(/\{/g, '&#123;').replace(/\}/g, '&#125;')
    const safe = quoteFor(markup ? escapeText(text) : text, quote)
    return quote === '`' ? safe.replace(/\$\{/g, '\\${') : safe
  }
  const parts = value.split(HOLE)
  return holes(value).reduce((out, hole, index) => out + hole + plainText(parts[index + 1]), plainText(parts[0]))
}

// Straight quotes, < and \\ can break a page that prints its text as it is, so they never reach a site's files.
export function tidy(value) {
  const text = squash(String(value ?? '')).replace(/(^|[\s([{—-])"/g, '$1“').replace(/"/g, '”')
  if (/[<>\\]/.test(text)) throw new Error('Leave out <, > and \\. This editor changes words, not code.')
  return text
}

// Applies edits to the files. Each edit is { places: [{ file, start }], was, value }, where `was` is the text it replaces.
export function applyEdits(files, changes) {
  const edits = changes.flatMap(({ places, was, value }) => places.map((place) => ({ ...place, was, value })))
  const changed = {}
  for (const file of new Set(edits.map((edit) => edit.file))) {
    const before = files[file]
    if (typeof before !== 'string') throw new Error('A file behind this text is gone. Reload the editor.')
    const { items } = readSources({ [file]: before })
    const jobs = edits.filter((edit) => edit.file === file).map((edit) => {
      const same = [...items.values()].filter((item) => item.text === edit.was)
      const item = same.find((option) => option.start === edit.start) || (same.length === 1 ? same[0] : null)
      if (!item) throw new Error(`This text changed since you opened it: “${edit.was.slice(0, 60)}”. Reload the editor.`)
      const value = tidy(edit.value)
      if (!value) throw new Error('Text can be changed but not left empty.')
      if ([...holes(value)].sort().join() !== [...holes(item.text)].sort().join()) throw new Error(`Keep the parts in braces as they are: ${holes(item.text).join(' ') || 'none here'}`)
      return { item, value }
    }).sort((a, b) => b.item.start - a.item.start)
    let after = before
    jobs.forEach(({ item, value }, index) => {
      if (index && jobs[index - 1].item.start < item.end) throw new Error('Two edits overlap. Reload the editor.')
      after = after.slice(0, item.start) + encode(item, value) + after.slice(item.end)
    })
    // Read it back: the file must still parse, with the new text in place and nothing else moved.
    const wanted = [...items.values()].map((item) => jobs.find((job) => job.item === item)?.value ?? item.text)
      .filter((text) => words(text) && !PHONE.test(text)).join('\n')
    if ([...readSources({ [file]: after }).items.values()].map((item) => item.text).join('\n') !== wanted) throw new Error('HQ could not safely write one of these changes, so nothing was saved.')
    changed[file] = after
  }
  return changed
}

export function pageFile(files, path) {
  const clean = path.replace(/^\//, '')
  return [clean, `${clean}index.html`, `${clean.replace(/\/$/, '')}.html`, `${clean}/index.html`, ...(clean ? [`public/${clean.replace(/\/$/, '')}/index.html`, `public/${clean.replace(/\/$/, '')}.html`, `public/${clean}`] : [])].find((file) => /\.html?$/i.test(file) && files[file] !== undefined) || ''
}

const textOf = (node) => node.nodeName === '#text' ? node.value : (node.childNodes || []).map(textOf).join('')
const firstHeading = (node) => {
  for (const child of node.childNodes || []) {
    if (/^h[1-3]$/.test(child.tagName)) return squash(textOf(child))
    const found = firstHeading(child)
    if (found) return found
  }
  return ''
}
const has = (names) => new RegExp(`(?:^|[\\s_-])(?:${names})(?=$|[\\s_-])`, 'i')
const FAQ = has('faqs?|accordion|questions?')
const PROOF = has('testimonials?|reviews?|gallery|portfolio|case-stud(?:y|ies)|before-after|projects')
const BUTTON = has('btn|button|cta|call')

// Which part of the editor a text belongs to: questions, proof, or calls and quotes. Goes from the text outward.
function zoneOf(parent, text) {
  const asks = /\?$/.test(squash(text))
  let menu = false
  for (let node = parent; node?.tagName; node = node.parentNode) menu ||= /^(?:nav|header|footer)$/.test(node.tagName)
  for (let node = parent; node?.tagName; node = node.parentNode) {
    const names = `${attribute(node, 'class') || ''} ${attribute(node, 'id') || ''}`
    if (node.tagName === 'button' || node.tagName === 'summary') { if (asks && !menu) return 'faq'; if (node.tagName === 'button') return 'calls' }
    if (node.tagName === 'a' && (/^(?:tel|sms|mailto):|#(?:quote|contact|call)/i.test(attribute(node, 'href') || '') || BUTTON.test(names))) return 'calls'
    if (/^(?:form|label)$/.test(node.tagName)) return 'calls'
    if (menu) continue
    if (node.tagName === 'details' || FAQ.test(names)) return 'faq'
    if (node.tagName === 'blockquote' || PROOF.test(names)) return 'proof'
    if (node.tagName === 'section') {
      const heading = firstHeading(node)
      if (/\bfaqs?\b|questions/i.test(heading)) return 'faq'
      if (/\breviews?\b|customers say|testimonial|before (?:and|&) after|(?:our|recent) (?:work|projects|jobs)/i.test(heading)) return 'proof'
    }
  }
  return ''
}
const inTop = (node) => { for (let at = node.parentNode; at?.tagName; at = at.parentNode) if (/^(?:header|nav)$/.test(at.tagName)) return true; return false }

// Picks out the editable text on a live page and marks it, so the preview can show edits in place.
export function readPage(index, html, path, { base, file = '', photo = () => null }) {
  const clean = html.replace(/<!--(?: |\/?\$[?!]?|)-->/g, '')
  const fields = new Map()
  const marks = []
  let total = 0
  const seen = new Map()
  const images = new Map()
  const add = (text, kind, zone = '') => {
    const key = `${kind === 'description'}:${squash(text)}`
    const nth = seen.get(key) || 0
    seen.set(key, nth + 1)
    const source = findSource(index, text, path, { file, nth, kind })
    if (!source) return null
    const { items: [item], items, fills } = source
    if (!fields.has(item.id)) fields.set(item.id, { id: item.id, places: items.map(({ file: name, start }) => ({ file: name, start })), text: item.text, kind, zone, fills })
    return { id: item.id, fills }
  }
  walkHtml(clean, (node, parent) => {
    const place = node.sourceCodeLocation
    if (!place || !words(node.value)) return
    const title = parent?.tagName === 'title'
    if (!title && !PHONE.test(node.value)) total++
    const source = add(node.value, title ? 'title' : /^h[1-6]$/.test(parent?.tagName) ? 'heading' : 'text', title ? '' : zoneOf(parent, node.value))
    if (source && !title) marks.push({ ...source, start: place.startOffset, end: place.endOffset })
  }, (node) => {
    if (node.tagName === 'meta' && attribute(node, 'name') === 'description') add(attribute(node, 'content') || '', 'description')
    const tag = node.tagName === 'img' && node.sourceCodeLocation?.startTag || node.tagName === 'img' && node.sourceCodeLocation
    const src = tag && (attribute(node, 'src') || '')
    const found = src && photo(src)
    if (!found) return
    const id = hash(found.file || found.link)
    if (!images.has(id)) images.set(id, { id, ...found, src: new URL(src, base).href, alt: attribute(node, 'alt') || '', top: inTop(node) })
    marks.push({ image: id, start: tag.startOffset + 4, end: tag.startOffset + 4 })
  })
  let marked = clean
  for (const { id, fills, image, start, end } of marks.sort((a, b) => b.start - a.start)) {
    if (image) { marked = `${marked.slice(0, start)} data-hq-photo="${image}"${marked.slice(start)}`; continue }
    const inner = marked.slice(start, end)
    const lead = inner.match(/^\s*/)[0]
    const tail = inner.trim() ? inner.match(/\s*$/)[0] : ''
    const data = escapeText(JSON.stringify(fills)).replace(/"/g, '&quot;')
    marked = `${marked.slice(0, start)}${lead}<hq-text data-id="${id}" data-fills="${data}">${inner.trim()}</hq-text>${tail}${marked.slice(end)}`
  }
  // The site's own scripts would redraw the page over the edits, so the preview runs without them.
  marked = marked.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '').replace(/<base\b[^>]*>/gi, '')
    .replace(/<meta\b[^>]*http-equiv[^>]*>/gi, '').replace(/<link\b[^>]*rel=["']?(?:modulepreload|preload)[^>]*>/gi, '')
  // The preview frame has no address of its own, so a style sheet marked crossorigin would be refused.
  marked = marked.replace(/(<link\b[^>]*?)\s+crossorigin(?:=(?:"[^"]*"|'[^']*'|[^\s>]+))?/gi, '$1')
  marked = marked.replace(/<head\b[^>]*>/i, (head) => `${head}<base href="${base}">`)
  return { html: marked, fields: [...fields.values()], images: [...images.values()], editable: marks.filter((mark) => mark.id).length, total }
}
