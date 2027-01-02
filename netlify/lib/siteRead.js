// Reads public web pages the way a visitor gets them: the owner's own websites, and the businesses on Google's page one.
import { lookup } from 'node:dns/promises'
import { BlockList } from 'node:net'
import { parse } from 'parse5'
import { socialKey } from '../../src/lib/social.js'
import { changesBetween, plainPath, sharedTerms } from '../../src/lib/seoPlan.js'

const MAX_PAGES = 60
const AT_ONCE = 10
const TOTAL = 8000
const EACH = 5000
const MAX_BYTES = 2_000_000
const HEADERS = { 'User-Agent': 'Mozilla/5.0 (compatible; hq-page-check/1.0)', Accept: 'text/html,application/xml;q=0.9,*/*;q=0.5' }

const bare = (name) => name.replace(/^www\./, '').toLowerCase()
// Only ordinary public https websites, never an IP address or a name inside a private network.
export const isPublic = (url) => url.protocol === 'https:' && !url.username && !url.port && /^(?:[a-z0-9-]+\.)+[a-z][a-z0-9-]*[a-z0-9]$/i.test(url.hostname) && !/\.(?:local|localhost|internal|intranet|lan|home|corp|test)$/i.test(url.hostname)

// A public name can still point inside a private network, so the addresses behind it are checked too.
const closed = new BlockList()
for (const [net, size] of [['0.0.0.0', 8], ['10.0.0.0', 8], ['100.64.0.0', 10], ['127.0.0.0', 8], ['169.254.0.0', 16], ['172.16.0.0', 12], ['192.0.0.0', 24], ['192.0.2.0', 24], ['192.168.0.0', 16], ['198.18.0.0', 15], ['198.51.100.0', 24], ['203.0.113.0', 24], ['224.0.0.0', 3]]) closed.addSubnet(net, size, 'ipv4')
const open6 = new BlockList()
open6.addSubnet('2000::', 3, 'ipv6')
for (const [net, size] of [['2001::', 32], ['2001:db8::', 32], ['2002::', 16]]) closed.addSubnet(net, size, 'ipv6')
export const isOpenAddress = ({ address, family }) => family === 4 ? !closed.check(address, 'ipv4') : open6.check(address, 'ipv6') && !closed.check(address, 'ipv6')
let find = (name) => lookup(name, { all: true })
export const useLookup = (fake) => { find = fake }
async function leadsOutside(url) {
  const found = await find(url.hostname)
  return found.length > 0 && found.every(isOpenAddress)
}

async function textOf(res) {
  const chunks = []
  let size = 0
  for await (const chunk of res.body || []) { chunks.push(chunk); size += chunk.length; if (size >= MAX_BYTES) break }
  return Buffer.concat(chunks).toString('utf8')
}

// Follows redirects by hand, so every stop is checked. Returns null for anything that is not a page.
export async function getPage(address, { hosts, until = Date.now() + EACH, kind = /html/ } = {}) {
  let url = new URL(address)
  for (let hop = 0; hop < 4; hop++) {
    if (!isPublic(url) || (hosts && !hosts.includes(bare(url.hostname))) || !await leadsOutside(url)) return null
    const res = await fetch(url, { headers: HEADERS, redirect: 'manual', signal: AbortSignal.timeout(Math.max(1, Math.min(EACH, until - Date.now()))) })
    const next = res.status >= 300 && res.status < 400 && res.headers.get('location')
    if (next) { url = new URL(next, url); continue }
    if (!res.ok || !kind.test(res.headers.get('content-type') || '')) { await res.body?.cancel(); return null }
    return { url, html: await textOf(res) }
  }
  return null
}

const SKIP = new Set(['script', 'style', 'noscript', 'template', 'svg', 'iframe'])
const FRAME = new Set(['header', 'nav', 'footer'])
const attr = (node, name) => node.attrs?.find((item) => item.name === name)?.value?.trim() ?? ''
const tidy = (text) => text.replace(/\s+/g, ' ').trim()
function words(node) {
  if (node.nodeName === '#text') return node.value
  return SKIP.has(node.nodeName) ? ' ' : (node.childNodes || []).map(words).join(['span', 'b', 'strong', 'em', 'i', 'a'].includes(node.nodeName) ? '' : ' ')
}

export function readHtml(html, address) {
  const url = new URL(address)
  const page = { path: url.pathname, title: '', description: '', canonical: '', noindex: false, h1: [], h2: [], h3: [], asks: [], links: [], menu: [], schema: [], images: 0, bare: 0, tel: false, form: false, social: {} }
  const text = []
  const social = (link) => { const key = socialKey(link); if (key) page.social[key] ||= link }
  const types = (data) => { for (const item of [data].flat()) if (item && typeof item === 'object') { if (item['@type']) page.schema.push(...[item['@type']].flat().map(String)); if (item['@graph']) types(item['@graph']); for (const link of [item.sameAs].flat()) social(link) } }
  const visit = (node, framed) => {
    const name = node.nodeName
    if (name === '#text') { if (!framed) text.push(node.value); return }
    if (name === 'script') { if (/ld\+json/i.test(attr(node, 'type'))) { try { types(JSON.parse(node.childNodes[0]?.value)) } catch { /* not readable */ } } return }
    if (name === 'title' && !page.title) { page.title = tidy(node.childNodes.map((item) => item.value || '').join('')).slice(0, 200); return }
    if (SKIP.has(name)) return
    if (name === 'meta' && /^description$/i.test(attr(node, 'name'))) page.description = attr(node, 'content').slice(0, 400)
    if (name === 'meta' && /^(?:robots|googlebot)$/i.test(attr(node, 'name')) && /noindex|none/i.test(attr(node, 'content'))) page.noindex = true
    if (name === 'link' && /\bcanonical\b/i.test(attr(node, 'rel')) && attr(node, 'href')) { try { page.canonical = new URL(attr(node, 'href'), url).href } catch { /* not an address */ } }
    const inside = framed || FRAME.has(name)
    if (name === 'a') {
      const href = attr(node, 'href')
      if (/^tel:/i.test(href)) page.tel = true
      else if (href && !/^(?:#|mailto:|sms:|javascript:)/i.test(href)) {
        try {
          const to = new URL(href, url)
          social(to.href)
          if (bare(to.hostname) === bare(url.hostname) && !/\.(?:png|jpe?g|webp|gif|svg|pdf|xml|ico|css|js|mp4)$/i.test(to.pathname)) (inside ? page.menu : page.links).push(to.pathname)
        } catch { /* not an address */ }
      }
    }
    if (name === 'form') page.form = true
    if (name === 'img' && !inside) { page.images++; if (!attr(node, 'alt')) page.bare++ }
    if (!inside && /^h[1-6]$|^(?:summary|dt|button)$/.test(name)) {
      const line = tidy(words(node)).slice(0, 200)
      if (line && /^h[1-3]$/.test(name)) page[name].push(line)
      if (line && (name === 'summary' || line.endsWith('?'))) page.asks.push(line)
    }
    for (const child of node.childNodes || []) visit(child, inside)
    if (/^(?:p|div|li|h[1-6]|section|td|br|summary|dt|dd)$/.test(name)) text.push(' ')
  }
  visit(parse(html), false)
  const all = tidy(text.join(''))
  const unique = (list) => [...new Set(list)]
  return {
    ...page, h1: page.h1.slice(0, 5), h2: page.h2.slice(0, 40), h3: page.h3.slice(0, 60), asks: unique(page.asks).slice(0, 40), schema: unique(page.schema).slice(0, 20),
    crawl: unique([...page.links, ...page.menu]), links: unique(page.links.map(plainPath)).slice(0, 150), menu: unique(page.menu.map(plainPath)).slice(0, 150),
    words: all.split(' ').filter((word) => /[a-z]/i.test(word)).length, text: all.slice(0, 15_000),
  }
}

// Reads up to 60 pages of one website, starting from the home page and the sitemap. Pages it could not reach this time keep their last reading.
export async function readSite(addresses, old, date) {
  const hosts = addresses.map((address) => bare(new URL(address).hostname))
  const until = Date.now() + TOTAL
  let home = null
  for (const address of addresses) { home = await getPage(new URL('/', address).href, { hosts, until }).catch(() => null); if (home) break }
  if (!home) return { ...old, hosts, at: new Date().toISOString(), pages: old?.pages || [], changes: old?.changes || [], problem: 'HQ could not open this website. Check its address on the Websites page' }
  const origin = home.url.origin
  const pages = new Map()
  const waiting = []
  const met = new Set()
  const meet = (path) => { const id = plainPath(path); if (!met.has(id) && !/^\/(?:api|\.netlify|wp-admin|cdn-cgi)\//.test(path)) { met.add(id); waiting.push(path) } }
  const keep = ({ url, html }) => { const { crawl, ...page } = readHtml(html, url); met.add(plainPath(page.path)); pages.set(plainPath(page.path), page); crawl.forEach(meet) }
  keep(home)
  const map = await getPage(`${origin}/sitemap.xml`, { hosts, until, kind: /xml|text/ }).catch(() => null)
  for (const [, link] of map?.html.matchAll(/<loc>\s*([^<\s]+)\s*<\/loc>/g) || []) { try { const to = new URL(link); if (hosts.includes(bare(to.hostname)) && !/\.xml$/.test(to.pathname)) meet(to.pathname) } catch { /* not an address */ } }
  const missed = new Set()
  while (waiting.length && pages.size < MAX_PAGES && Date.now() < until - 200) {
    const now = waiting.splice(0, Math.min(AT_ONCE, MAX_PAGES - pages.size))
    await Promise.all(now.map(async (path) => {
      // A page that answers with an error is gone. One that only took too long keeps its last reading.
      const found = await getPage(origin + path, { hosts, until }).catch(() => { missed.add(plainPath(path)); return null })
      if (found) keep(found)
    }))
  }
  for (const path of waiting) missed.add(plainPath(path))
  for (const page of old?.pages || []) { const id = plainPath(page.path); if (missed.has(id) && !pages.has(id) && pages.size < MAX_PAGES) { pages.set(id, page); missed.delete(id) } }
  const list = [...pages.values()]
  // Only pages HQ could not read before this moment count as new, so a slow day never looks like new pages.
  const unread = new Set(old?.missed || [])
  const changes = changesBetween(old?.pages, list, date).filter((item) => item.what !== 'New page' || !(old.more && unread.has(plainPath(item.path))))
  const empty = list.every((page) => page.words < 30)
  return { hosts, at: new Date().toISOString(), pages: list, missed: [...missed].slice(0, 300), more: missed.size > 0, changes: [...changes, ...(old?.changes || [])].slice(0, 120), problem: empty ? 'This website\'s text only appears after its code runs, so HQ cannot read it, and Google may have trouble too' : '' }
}

// What the businesses on page one write about. Some websites refuse to be read, and those are left out.
export async function readRivals(seen, hosts, { keyword, city, state }) {
  const links = seen.results.filter((item) => item.kind === 'business' && !hosts.includes(item.site)).slice(0, 6)
  const read = (await Promise.all(links.map(async (item) => {
    const found = await getPage(item.link).catch(() => null)
    const page = found && readHtml(found.html, found.url)
    return page && page.words >= 100 ? { site: item.site, page } : null
  }))).filter(Boolean)
  const sizes = read.map(({ page }) => page.words).sort((a, b) => a - b)
  return {
    at: new Date().toISOString(), words: sizes[Math.floor(sizes.length / 2)] || 0,
    pages: read.map(({ site, page }) => ({ site, words: page.words, headings: page.h2.length + page.h3.length, questions: page.asks.length })),
    terms: read.length > 1 ? sharedTerms(read.map(({ page }) => `${page.h1.join('. ')}. ${page.text}`), { keyword, city, state }) : [],
  }
}
