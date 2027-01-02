// Puts reviews and before and after jobs into a live website's own files, and reads them back.
import { createHash } from 'node:crypto'
import { factsBlock, isShown, pagesBlock, PROOF_STYLE, realReviews, reviewBlock, workBlock, workOn } from '../../src/lib/proof.js'
import { servicePages } from '../../src/lib/siteEditor.js'
import { madePages, staticFolder } from './sitePages.js'
import { codeEnds, htmlEnd, pageEnd } from './siteNap.js'
import { attribute, pageFile, parseSource, walkHtml } from './siteSource.js'

const isHtml = (file) => /\.html?$/i.test(file)
// The order the blocks have on a page.
const KINDS = ['work', 'reviews', 'about', 'pages']
const HTML = /<section\b[^>]*data-hq-proof=(["'])(work|reviews|about|pages)\1[^>]*>[\s\S]*?<\/section>/g
const JSX = /<div data-hq-box="proof" dangerouslySetInnerHTML=\{\{ __html: ("(?:\\.|[^"\\])*") \}\} \/>/g
const STYLE = /<style data-hq-proof-style>[\s\S]*?<\/style>/g
const pathOf = (file) => `/${file.replace(/^public\//, '').replace(/(?:^|\/)index\.html?$/i, '').replace(/\.html?$/i, '')}`
const plain = (path) => path.replace(/index\.html?$/i, '').replace(/\.html?$/i, '').replace(/\/$/, '') || '/'
const attempt = (work) => { try { return work() } catch { return null } }
const isOurs = (file) => /(?:^|\/)hq-proof\.js$/.test(file)
const textOf = (node) => node.nodeName === '#text' ? node.value : (node.childNodes || []).map(textOf).join('')

// The file that draws the home page: one named for it, or the one the "/" route points at.
function homeFile(files) {
  if (files['index.html'] && !Object.keys(files).some((file) => /\.(?:jsx|tsx|vue|svelte)$/i.test(file)) && !/<div id=["']?(?:root|app|__next)["']?>\s*<\/div>/i.test(files['index.html'])) return 'index.html'
  const names = Object.keys(files)
  const named = [/^(?:src\/)?app\/(?:\([^)]*\)\/)?page\.[jt]sx?$/, /^(?:src\/)?pages\/index\.[jt]sx?$/, /(?:^|\/)(?:pages|views|screens|routes)\/(?:home|index|landing)(?:-?page)?(?:\/index)?\.[jt]sx?$/i, /(?:^|\/)home-?page\.[jt]sx?$/i]
    .map((test) => names.find((file) => test.test(file))).find(Boolean)
  if (named) return named
  const app = names.find((file) => /^(?:src\/)?app\.[jt]sx?$/i.test(file))
  const route = app && (/<Route\b[^>]*(?:\bindex\b|path=["']\/["'])[^>]*element=\{\s*<(\w+)/.exec(files[app]) || /element=\{\s*<(\w+)[^>]*\/?>\s*\}[^>]*path=["']\/["']/.exec(files[app]))
  if (route) {
    const from = new RegExp(`import\\s+(?:\\{[^}]*\\b${route[1]}\\b[^}]*\\}|${route[1]})\\s+from\\s+["']([^"']+)["']`).exec(files[app])?.[1]
    const tail = from?.replace(/^(?:@|~|\.)?\/+/, '')
    return tail && names.find((file) => file.replace(/\.[jt]sx?$/, '').replace(/\/index$/, '').endsWith(tail)) || ''
  }
  return app && !/<(?:Routes|Route|Switch)\b|createBrowserRouter/.test(files[app]) ? app : ''
}

// Some websites draw many pages with one file, or make their pages with a script. There, one small file of HQ's own adds the blocks.
const PROOF = '/hq-proof.js'
const FILE = /^const pages = (\{.*\})$/m
function runner() {
  let box = null
  const show = () => {
    const path = location.pathname.replace(/index\.html?$/i, '').replace(/\.html?$/i, '').replace(/\/$/, '') || '/'
    if (box && box.isConnected && box.dataset.at === path) return
    if (box) box.remove()
    box = null
    if (!Object.hasOwn(pages, path)) return // eslint-disable-line no-undef
    box = document.createElement('div')
    box.dataset.at = path
    box.innerHTML = pages[path] // eslint-disable-line no-undef
    const foot = [...document.querySelectorAll('footer')].filter((node) => !node.closest('article,blockquote,figure')).at(-1)
    if (foot) foot.before(box)
    else (document.querySelector('main') || document.body).append(box)
  }
  // The website's own code goes first.
  const start = () => setTimeout(() => { show(); new MutationObserver(show).observe(document.body, { childList: true, subtree: true }) }, 300)
  if (document.readyState === 'complete') start()
  else addEventListener('load', start)
}
const writeScript = (pages) => `// Made by HQ: the reviews and before and after jobs on this website. Change them in Quick Edit.\nconst pages = ${JSON.stringify(pages).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, ' ')}\n;(${runner})()\n`
const readScript = (files) => { const file = Object.keys(files).find(isOurs); return file ? attempt(() => JSON.parse(FILE.exec(files[file])[1])) || {} : {} }

// Every page of the website gets HQ's file through the code that closes the page.
export function addTag(files, src = PROOF) {
  const TAG = `<script src="${src}" defer></script>`
  const changed = {}
  for (const [file, source] of Object.entries(files)) {
    if (typeof source !== 'string' || /(?:^|\/)hq-\w+\.js$/.test(file) || source.includes(src) || !source.includes('</body>')) continue
    const ends = isHtml(file) ? [source.toLowerCase().lastIndexOf('</body>')] : /\.[cm]?[jt]sx?$/i.test(file) ? (attempt(() => codeEnds(file, source, 'body')) || []).map((end) => end.at) : []
    let next = source
    for (const at of ends.sort((a, b) => b - a)) {
      const quote = !isHtml(file) && codeEnds(file, source, 'body').find((end) => end.at === at).wrap === '"'
      next = next.slice(0, at) + (quote ? TAG.replaceAll('"', "'") : TAG) + next.slice(at)
    }
    if (next !== source && (isHtml(file) || attempt(() => parseSource(file, next)))) changed[file] = next
  }
  return changed
}
export const canTag = (files, src = PROOF) => Object.values(files).some((source) => typeof source === 'string' && source.includes(src)) || Object.keys(addTag(files, src)).length > 0

// A page has a place for jobs when one file draws that page alone.
function fileFor(files, path, paths) {
  const at = plain(path)
  if (at === '/') return homeFile(files)
  const html = pageFile(files, path)
  if (html) return html
  const last = at.split('/').at(-1).replace(/[^a-z\d]/gi, '').toLowerCase()
  const fits = Object.keys(files).filter((file) => /\.(?:jsx|tsx)$/i.test(file) && !/\[/.test(file) && /(?:^|\/)(?:pages|app|views|routes|screens)\//i.test(file)
    && file.replace(/\/(?:page|index)\.[jt]sx$/i, '').replace(/\.[jt]sx$/i, '').split('/').at(-1).replace(/[^a-z\d]/gi, '').replace(/page$/i, '').toLowerCase() === last)
  return fits.length === 1 && paths.filter((other) => plain(other).split('/').at(-1) === at.split('/').at(-1)).length < 2 ? fits[0] : ''
}

function readBlocks(markup, path, found) {
  let item = null
  walkHtml(markup, null, (node) => {
    const get = (name) => attribute(node, name)
    if (get('data-site')) found.site = get('data-site')
    if (get('data-job')) { item = found.jobs.get(get('data-job')) || { id: get('data-job'), title: '', before: '', after: '', text: '', beforeText: '', afterText: '', by: '', look: '', pages: [] }; item.look = get('data-look') || ''; if (!item.pages.includes(path)) item.pages.push(path); found.jobs.set(item.id, item) }
    if (get('data-review')) { item = { id: get('data-review'), name: '', text: '', date: '', link: '', stars: Number(get('data-stars')) || 0, of: get('data-of') || '' }; found.reviews.set(item.id, item) }
    if (get('data-facts')) found.facts = attempt(() => JSON.parse(get('data-facts'))) || {}
    if (get('data-place')) { const place = attempt(() => JSON.parse(get('data-place'))); if (place?.title || place?.url) found.place = place }
    const part = get('data-p')
    if (part && item) item[part] = part === 'before' || part === 'after' ? get('src') : part === 'link' ? get('href') : textOf(node).trim()
  })
}

// Where each block is now, and which pages can hold one.
export function findProof(files, pages = [], cities = null) {
  const found = { jobs: new Map(), reviews: new Map(), place: null }
  const home = homeFile(files)
  const service = servicePages(pages, cities)
  const any = canTag(files)
  const owner = new Map([[home, '/'], ...service.map((path) => [fileFor(files, path, pages), plain(path)])])
  for (const [path, markup] of Object.entries(readScript(files))) readBlocks(markup, path, found)
  for (const [file, source] of Object.entries(files)) {
    if (typeof source !== 'string' || !source.includes('data-hq-') || isOurs(file)) continue
    const path = owner.get(file) || (isHtml(file) ? plain(pathOf(file)) : '')
    if (!path) continue
    for (const [all] of source.matchAll(HTML)) readBlocks(all, path, found)
    for (const [, text] of source.matchAll(JSX)) readBlocks(JSON.parse(text), path, found)
  }
  return {
    reviews: [...found.reviews.values()], projects: [...found.jobs.values()], place: found.place, facts: found.facts || {}, site: found.site || '',
    spots: [...(home || any ? ['/'] : []), ...service.filter((path) => any || fileFor(files, path, pages)).map(plain)],
  }
}

// A block stays where it is. Only its content changes. Gives back null when the page has no clear end.
function inHtml(source, blocks) {
  const left = [...blocks]
  const bare = source.replace(STYLE, '').replace(HTML, (all, q, kind) => { const at = KINDS.indexOf(kind); const block = left[at]; left[at] = ''; return block })
  if (!blocks.some(Boolean)) return bare
  const add = left.join('')
  const foot = htmlEnd(bare, 'footer')
  const at = htmlEnd(bare, 'main')?.at ?? (foot ? bare.lastIndexOf('<footer', foot.at) : bare.toLowerCase().lastIndexOf('</body>'))
  if (add && at < 0) return null
  const next = add ? bare.slice(0, at) + add + bare.slice(at) : bare
  const head = Math.max(0, next.search(/<\/head>/i))
  return `${next.slice(0, head)}<style data-hq-proof-style>${PROOF_STYLE}</style>${next.slice(head)}`
}

function inCode(file, source, text, style) {
  const box = (html) => `<div data-hq-box="proof" dangerouslySetInnerHTML={{ __html: ${JSON.stringify(html).replace(/</g, '\\u003c')} }} />`
  let next = source
  if (source.match(JSX)) next = source.replace(JSX, () => box(text && style + text))
  else if (text) {
    const end = attempt(() => pageEnd(file, source))
    if (end?.wrap !== 'jsx') return null
    // A page with its own footer shows the block above it.
    const foot = attempt(() => codeEnds(file, source, 'footer'))?.filter((item) => item.wrap === 'jsx' && item.at < end.at).at(-1)
    const lead = foot ? foot.at + '</footer>'.length - foot.around.length : source.slice(0, end.at).search(/<(?:Site)?Footer\b[^<>]*\/>\s*$/)
    const at = lead > 0 ? lead : end.at
    next = source.slice(0, at) + box(style + text) + source.slice(at)
  }
  return attempt(() => parseSource(file, next)) ? next : null
}

// `photos` holds the new pictures by their reference, as data addresses.
export function applyProof(files, images, { reviews, place, projects, facts = {}, brand, site = '', logo = '', photos = {} }, pages = []) {
  const changed = {}
  const folder = staticFolder(files, images)
  const made = madePages(files)
  const stored = new Map()
  const photo = (src) => {
    if (!src.startsWith('hq-photo:')) return src
    if (!stored.has(src)) {
      const [, type, base64] = /^data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)$/.exec(photos[src] || '') || []
      if (!base64) throw new Error('Choose the new photos again.')
      const path = `images/hq-${createHash('sha256').update(base64).digest('hex').slice(0, 16)}.${type === 'jpeg' ? 'jpg' : type}`
      changed[folder + path] = { base64 }
      stored.set(src, `/${path}`)
    }
    return stored.get(src)
  }
  const home = homeFile(files)
  const style = `<style>${PROOF_STYLE}</style>`
  const draw = (path, source = '') => {
    const mine = workOn(projects, path)
    const has = (kind) => path === '/' || new RegExp(`data-hq-proof=\\\\?["']${kind}`).test(source)
    return [mine.length ? workBlock(mine, { brand, site, logo, photo, home: path === '/' }) : '', has('reviews') ? reviewBlock(reviews, place, { brand }) : '', has('about') ? factsBlock(facts, { brand, className: '' }) : '', path === '/' ? pagesBlock(made) : '']
  }
  const wanted = new Set(projects.filter(isShown).flatMap((item) => item.pages.map(plain)))
  if (realReviews(reviews).length || place?.url || made.length || factsBlock(facts, { brand })) wanted.add('/')
  const byScript = {}
  const owned = new Map()
  for (const path of wanted) {
    const file = fileFor(files, path, pages)
    if (file && !isOurs(file)) owned.set(file, path)
    else byScript[path] = true
  }
  // Files that have a block already are written again, so a removed review or job goes away everywhere.
  for (const [file, source] of Object.entries(files)) if (typeof source === 'string' && !isOurs(file) && (source.match(HTML) || source.match(JSX)) && !owned.has(file)) owned.set(file, file === home ? '/' : isHtml(file) ? plain(pathOf(file)) : file)
  for (const [file, path] of owned) {
    const source = files[file]
    const blocks = draw(path, source)
    const next = isHtml(file) ? inHtml(source, blocks) : inCode(file, source, blocks.join(''), style)
    if (next === null) byScript[path] = true
    else if (next !== source) changed[file] = next
  }
  const old = Object.keys(files).find(isOurs)
  const pagesOf = Object.fromEntries(Object.keys(byScript).map((path) => [path, style + draw(path).join('')]))
  if (Object.keys(pagesOf).length || old) {
    if (!canTag(files)) throw new Error('HQ could not find where this website’s pages end, so nothing was saved.')
    const next = writeScript(pagesOf)
    if (next !== files[old]) changed[old || `${folder}hq-proof.js`] = next
    Object.assign(changed, addTag({ ...files, ...changed }))
  }
  return changed
}
