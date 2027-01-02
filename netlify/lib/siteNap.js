// NAP: a website's business name, address, phone and email, in the footer of every page and on the Contact page.
import { digitsOf, replaceWords } from './siteDetails.js'
import { parseSource, walkHtml } from './siteSource.js'

const isHtml = (file) => /\.html?$/i.test(file)
const isCode = (file) => /\.(?:js|mjs|cjs|jsx|ts|tsx)$/i.test(file)
const BLOCK = /(<address\b[^>]*data-hq-nap=["'](footer|contact)["'][^>]*>)([\s\S]*?)(<\/address>)/g
const PART = /<(strong|span|a)\b[^>]*data-nap=(["'])(name|address|phone|email)\2[^>]*>([\s\S]*?)<\/\1>/g
const ORDER = ['name', 'address', 'phone', 'email']
const MAIL = /mailto:([\w.+-]+@[\w-]+(?:\.[\w-]+)+)/gi
export const isMail = (text) => /^[^\s@<>"'{}`\\]+@[^\s@<>"'{}`\\]+\.[a-z]{2,}$/i.test(text)

// The same text is safe in HTML, in JSX and inside a quoted string, because every special letter is written as a code.
const safe = (text) => text.replace(/[&<>"'`{}$\\]/g, (letter) => `&#${letter.charCodeAt(0)};`)
const plain = (html) => html.replace(/<br\s*\/?>/gi, '\n').replace(/<[^>]+>/g, '').replace(/&#(\d+);/g, (all, code) => String.fromCharCode(code)).replace(/&quot;/g, '"').replace(/&lt;/g, '<').replace(/&gt;/g, '>').replace(/&amp;/g, '&').split('\n').map((line) => line.trim()).filter(Boolean).join('\n')

function part(key, value, q) {
  const text = safe(value)
  if (key === 'name') return `<strong data-nap=${q}name${q}>${text}</strong>`
  if (key === 'address') return `<span data-nap=${q}address${q}>${value.split(/\s*\n\s*/).filter(Boolean).map(safe).join('<br />')}</span>`
  if (key === 'phone') { const number = digitsOf(value); return `<a data-nap=${q}phone${q} href=${q}tel:+1${number}${q}>(${number.slice(0, 3)}) ${number.slice(3, 6)}-${number.slice(6)}</a>` }
  return `<a data-nap=${q}email${q} href=${q}mailto:${text}${q}>${text}</a>`
}
const join = (parts) => ORDER.map((key) => parts[key]).filter(Boolean).join('<br />')

const HTML_STYLE = 'font-style:normal;line-height:1.6;padding:16px;text-align:center;flex-basis:100%;grid-column:1/-1'
const JSX_STYLE = "{{ fontStyle: 'normal', lineHeight: 1.6, padding: 16, textAlign: 'center', flexBasis: '100%', gridColumn: '1 / -1' }}"

// Name and address always go together. A phone or email that this part of the site shows already is not repeated.
function block(spot, nap, around, wrap) {
  const q = wrap === '"' ? "'" : '"'
  const has = { phone: /tel:|telHref|\bphone\b/i.test(around), email: /mailto:|[\w.]@[\w-]+\.[a-z]/i.test(around) }
  const parts = Object.fromEntries(ORDER.filter((key) => nap[key] && !has[key]).map((key) => [key, part(key, nap[key], q)]))
  return `<address data-hq-nap=${q}${spot}${q} style=${wrap === 'jsx' ? JSX_STYLE : `${q}${HTML_STYLE}${q}`}>${join(parts)}</address>`
}

const put = (source, at, text) => source.slice(0, at) + text + source.slice(at)

// Where a tag closes in a plain page. The last one is the page's own; a review card can have a small footer too.
export function htmlEnd(source, tag) {
  const ends = []
  walkHtml(source, null, (node) => { if (node.tagName === tag && node.sourceCodeLocation?.endTag) ends.push(node.sourceCodeLocation) })
  const last = ends.at(-1)
  return last && { at: last.endTag.startOffset, around: source.slice(last.startOffset, last.endOffset), wrap: 'html' }
}

export function codeEnds(file, source, tag) {
  const found = []
  const { tree, shift } = parseSource(file, source)
  const visit = (node, inside) => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) return node.forEach((child) => visit(child, inside))
    if (node.type === 'JSXElement') {
      const name = node.openingElement.name.name
      if (name === tag && node.closingElement && !inside) found.push({ at: node.closingElement.start - shift, around: source.slice(node.start - shift, node.end - shift), wrap: 'jsx' })
      if (/^(?:article|blockquote|figure)$/.test(name)) inside = true
    }
    if (node.type === 'StringLiteral' || node.type === 'TemplateElement') {
      const from = node.start - shift + (node.type === 'StringLiteral' ? 1 : 0)
      const text = source.slice(from, node.end - shift)
      const at = text.lastIndexOf(`</${tag}>`)
      if (at >= 0) found.push({ at: from + at, around: text.slice(Math.max(0, text.lastIndexOf(`<${tag}`, at)), at), wrap: node.type === 'StringLiteral' ? source[from - 1] : '`' })
      return
    }
    for (const key of Object.keys(node)) if (!/^(?:loc|extra|comments|errors|leadingComments|trailingComments|innerComments)$/.test(key)) visit(node[key], inside)
  }
  visit(tree.program, false)
  return found
}

// The largest piece of JSX in a file is the page itself.
export function pageEnd(file, source) {
  const main = codeEnds(file, source, 'main').at(-1)
  if (main) return { ...main, around: source }
  const { tree, shift } = parseSource(file, source)
  let best = null
  const visit = (node) => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) return node.forEach(visit)
    if (node.type === 'JSXElement' || node.type === 'JSXFragment') { if (!best || node.end - node.start > best.end - best.start) best = node; return }
    for (const key of Object.keys(node)) if (!/^(?:loc|extra|comments|errors|leadingComments|trailingComments|innerComments)$/.test(key)) visit(node[key])
  }
  visit(tree.program)
  const close = best?.closingElement || best?.closingFragment
  return close ? { at: close.start - shift, around: source, wrap: 'jsx' } : null
}

// The file behind the Contact page, when the site has one. A contact form, button or pop-up is not the page.
export function contactFile(files) {
  const rank = (file) => {
    const path = file.toLowerCase()
    if (/(?:^|\/)contact(?:-us)?(?:\/index)?\.html?$/.test(path)) return 1
    if (!/\.(?:jsx|tsx|js)$/.test(path)) return 0
    if (/(?:^|\/)contact(?:-?us)?(?:\/(?:page|index))?\.[jt]sx?$/.test(path)) return 2
    return /(?:^|\/)contact-?(?:us-?)?(?:page|section|view)\.[jt]sx?$/.test(path) ? 3 : 0
  }
  return Object.keys(files).map((file) => [rank(file), file]).filter(([score]) => score).sort((a, b) => a[0] - b[0] || a[1].length - b[1].length)[0]?.[1] || ''
}

const attempt = (work) => { try { return work() } catch { return null } }

// What the editor shows. The block HQ made says the address; the email is the one the page links to.
export function findNap(files, html) {
  const blocks = Object.values(files).flatMap((source) => [...source.matchAll(BLOCK)])
  const saved = {}
  for (const found of blocks) for (const [, , , key, text] of found[3].matchAll(PART)) saved[key] ||= plain(text)
  const mails = [...html.matchAll(MAIL), ...Object.values(files).flatMap((source) => [...source.matchAll(MAIL)])]
  return { address: saved.address || '', email: saved.email || mails[0]?.[1] || '', phone: saved.phone || '', contact: Boolean(contactFile(files)) }
}

function replaceMail(files, from, to) {
  const changed = {}
  for (const [file, source] of Object.entries(files)) {
    const next = source.replace(MAIL, (all, mail) => mail.toLowerCase() === from.toLowerCase() ? `mailto:${to}` : all)
    if (next !== source) changed[file] = next
  }
  try { Object.assign(changed, replaceWords({ ...files, ...changed }, { from, to })) } catch { /* It may only be in links. */ }
  return changed
}

export function readNap(value) {
  if (!value || typeof value !== 'object') throw new Error('HQ could not read the business details.')
  const text = (key, max) => String(value[key] ?? '').trim().slice(0, max)
  const nap = { name: text('name', 90).replace(/\s+/g, ' '), address: text('address', 240), phone: text('phone', 30), email: text('email', 200) }
  if (!nap.name) throw new Error('Add the business name first.')
  if (nap.phone && !/^[2-9]\d{9}$/.test(digitsOf(nap.phone))) throw new Error('Enter a 10-digit phone number.')
  if (nap.email && !isMail(nap.email)) throw new Error('Enter a full email address.')
  return nap
}

export function applyNap(files, value) {
  const nap = readNap(value)
  const changed = {}
  const now = () => ({ ...files, ...changed })
  const email = findNap(files, '').email
  if (email && nap.email && email.toLowerCase() !== nap.email.toLowerCase()) Object.assign(changed, replaceMail(files, email, nap.email))

  const places = { footer: 0, contact: 0 }
  // Blocks that are there already keep their own look, name and number. Only the address and email are written again.
  for (const [file, source] of Object.entries(now())) {
    const next = source.replace(BLOCK, (all, open, spot, inner, close) => {
      places[spot]++
      const q = open.match(/data-hq-nap=(["'])/)[1]
      const parts = Object.fromEntries([...inner.matchAll(PART)].map((found) => [found[3], found[0]]))
      if (nap.address) parts.address = part('address', nap.address, q)
      else delete parts.address
      if (parts.email || !email) { if (nap.email) parts.email = part('email', nap.email, q); else delete parts.email }
      return open + join(parts) + close
    })
    // Pages made by HQ also tell Google the address, in their search details.
    const told = next !== source && isHtml(file) ? next.replace(/("@type":"LocalBusiness",)([^{}]*?)"address":"(?:\\.|[^"\\])*",|("@type":"LocalBusiness",)/, (all, head = '', middle = '', bare = '') => `${head || bare}${middle}${nap.address ? `"address":${JSON.stringify(nap.address).replace(/</g, '\\u003c')},` : ''}`) : next
    if (told !== source) changed[file] = told
  }
  if (!nap.address && !(nap.email && !email) && !(nap.phone && !places.footer)) return changed

  const add = (file, place, spot) => {
    if (!place) return
    const next = put(now()[file], place.at, block(spot, nap, place.around, place.wrap))
    // A file HQ could not read back is left as it was.
    if (isCode(file) && !attempt(() => parseSource(file, next))) return
    changed[file] = next
    places[spot]++
  }
  if (!places.footer) {
    for (const [file, source] of Object.entries(now())) {
      if (isHtml(file)) add(file, htmlEnd(source, 'footer'), 'footer')
      else if (isCode(file) && source.includes('</footer>')) add(file, attempt(() => codeEnds(file, source, 'footer'))?.at(-1), 'footer')
    }
    // No footer anywhere: the end of every page does the same job.
    if (!places.footer) for (const [file, source] of Object.entries(now())) if (isHtml(file)) { const at = source.toLowerCase().lastIndexOf('</body>'); if (at >= 0) add(file, { at, around: '', wrap: 'html' }, 'footer') }
    if (!places.footer) throw new Error('HQ could not find the bottom of this site\'s pages, so it could not add the address.')
  }
  if (!places.contact) {
    const file = contactFile(files)
    const source = now()[file]
    if (file) add(file, isHtml(file) ? (() => { const main = htmlEnd(source, 'main'); const foot = htmlEnd(source, 'footer'); return main ? main : foot ? { at: source.lastIndexOf('<footer', foot.at), around: source.slice(0, source.lastIndexOf('<footer', foot.at)), wrap: 'html' } : null })() : attempt(() => pageEnd(file, source)), 'contact')
  }
  return changed
}
