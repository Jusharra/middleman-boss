// Adds finished pages to a live website, inside the header, footer and styles of its own home page.
import { attribute, walkHtml } from './siteSource.js'
import { livePage } from '../../src/lib/livePages.js'

const isCode = (file) => /\.(?:jsx|tsx|vue|svelte|astro)$/i.test(file)
const textOf = (node) => node.nodeName === '#text' ? node.value : (node.childNodes || []).map(textOf).join('')
const quote = (text) => String(text).replace(/&/g, '&amp;').replace(/"/g, '&quot;')
const attrs = (node) => (node?.attrs || []).filter(({ name }) => !/^(?:on|data-reactroot)/i.test(name)).map(({ name, value }) => ` ${name}="${quote(value)}"`).join('')
export const staticFolder = (files, images = []) => [...images, ...Object.keys(files)].some((file) => file.startsWith('public/')) || Object.keys(files).some(isCode) ? 'public/' : ''
// Only websites made of plain pages keep the same file names after each build, so only there can a page point at the style and script files.
const isPlain = (files) => Boolean(files['index.html']) && !Object.keys(files).some(isCode)

// A menu made of buttons needs the site's own code. On a new page each button becomes a link to the part of the home page it opens.
const partOf = (words, ids) => {
  const list = words.toLowerCase().split(/[^a-z\d]+/).filter((word) => word.length > 3)
  return ids.find((id) => list.some((word) => { const name = id.toLowerCase(); return name.startsWith(word) || word.startsWith(name) }))
}
function linked(markup, ids) {
  const edits = []
  walkHtml(markup, null, (node) => {
    const place = node.sourceCodeLocation
    const words = node.tagName === 'button' ? textOf(node).replace(/\s+/g, ' ').trim() : ''
    if (!words || !place?.startTag || !place.endTag || attribute(node, 'type') === 'submit') return
    const id = /^home$/i.test(words) ? '' : partOf(words, ids)
    if (id === undefined) return
    edits.push([place.startTag.startOffset, place.startTag.endOffset, `<a href="/${id && `#${quote(id)}`}"${attrs({ attrs: node.attrs.filter(({ name }) => /^(?:class|id|style)$/.test(name)) })}>`], [place.endTag.startOffset, place.endTag.endOffset, '</a>'])
  })
  return edits.sort((a, b) => b[0] - a[0]).reduce((text, [start, end, next]) => text.slice(0, start) + next + text.slice(end), markup)
}

const chain = (node) => { const list = []; for (let at = node?.parentNode; at?.tagName && !/^(?:body|html)$/.test(at.tagName); at = at.parentNode) list.unshift(at); return list }

// Links and pictures that were meant from the home page work from any page.
function rooted(markup, base) {
  const edits = []
  const move = (value) => {
    if (!value || /^(?:[a-z][a-z\d+.-]*:|\/\/)/i.test(value)) return value
    if (value.startsWith('#')) return value === '#' ? value : `/${value}`
    const url = new URL(value, `${base}/`)
    return url.pathname + url.search + url.hash
  }
  walkHtml(markup, null, (node) => {
    const places = node.sourceCodeLocation?.attrs || node.sourceCodeLocation?.startTag?.attrs || {}
    const set = (name, value) => { if (places[name] && value !== attribute(node, name)) edits.push([places[name].startOffset, places[name].endOffset, `${name}="${quote(value)}"`]) }
    for (const name of ['href', 'src', 'action', 'poster']) set(name, move(attribute(node, name)))
    const list = attribute(node, 'srcset')
    if (list) set('srcset', list.split(/,\s+/).map((item) => { const [address, ...size] = item.trim().split(/\s+/); return [move(address), ...size].join(' ') }).join(', '))
    // A site that fades its parts in with a script would leave them unseen.
    const style = attribute(node, 'style')
    if (/(?:opacity:\s*0(?![.\d])|transform:)/.test(style || '')) set('style', style.replace(/(?:opacity:\s*0(?![.\d])|transform:[^;]*);?/g, ''))
    for (const name of Object.keys(places)) if (/^on/i.test(name)) edits.push([places[name].startOffset, places[name].endOffset, ''])
    if (attribute(node, 'aria-current') === 'page') edits.push([places['aria-current'].startOffset, places['aria-current'].endOffset, ''])
  })
  return edits.sort((a, b) => b[0] - a[0]).reduce((text, [start, end, next]) => text.slice(0, start) + next + text.slice(end), markup)
}

// Style files of a built site get a new name on every build, so their rules are copied into the page, small fonts included.
async function inlined(href, get) {
  const css = await get(href, 'text')
  let room = 350_000
  let out = ''
  let last = 0
  for (const match of css.matchAll(/url\(\s*(["']?)([^"')]+)\1\s*\)/g)) {
    const [all, , value] = match
    out += css.slice(last, match.index)
    last = match.index + all.length
    if (/^(?:data:|#)/.test(value)) { out += all; continue }
    const url = new URL(value, href)
    const font = url.origin === new URL(href).origin && /\.woff2$/i.test(url.pathname) && room > 0 && await get(url.href, 'bytes').catch(() => null)
    if (font && font.length <= room) { room -= font.length; out += `url(data:font/woff2;base64,${font.toString('base64')})` } else out += `url("${url.origin === new URL(href).origin ? url.pathname + url.search : url.href}")`
  }
  return (out + css.slice(last)).replace(/<\/style/gi, '<\\/style')
}

export async function readShell(html, base, files, get) {
  const plain = isPlain(files)
  const found = { headers: [], footers: [], head: [], scripts: [], links: [], ids: [], buttons: [] }
  const text = html.replace(/<!--[\s\S]*?-->/g, '')
  walkHtml(text, null, (node) => {
    const tag = node.tagName
    if (tag === 'html') found.html = node
    if (tag === 'body') found.body = node
    const inside = chain(node).some((item) => /^(?:main|article|section|blockquote|figure|header|footer)$/.test(item.tagName))
    if ((tag === 'header' || tag === 'nav') && !inside && node.sourceCodeLocation?.endTag && !found.footers.length) found.headers.push(node)
    if (tag === 'footer' && !chain(node).some((item) => /^(?:article|blockquote|figure)$/.test(item.tagName)) && node.sourceCodeLocation?.endTag) found.footers.push(node)
    if (tag === 'link' && /^(?:stylesheet|icon|shortcut icon|apple-touch-icon|preconnect)$/i.test(attribute(node, 'rel') || '')) found.head.push(node)
    if (tag === 'style' || (tag === 'meta' && attribute(node, 'name') === 'theme-color')) found.head.push(node)
    if (tag === 'script' && !/json/i.test(attribute(node, 'type') || '')) found.scripts.push(node)
    if (/^(?:section|div|form)$/.test(tag) && /^[a-z][\w-]*$/i.test(attribute(node, 'id') || '') && !/^(?:root|app|__next)$/.test(attribute(node, 'id'))) found.ids.push(attribute(node, 'id'))
    if (tag === 'button') found.buttons.push(textOf(node).replace(/\s+/g, ' ').trim())
    if (tag === 'a') found.links.push({ href: attribute(node, 'href') || '', text: textOf(node).replace(/\s+/g, ' ').trim() })
  })
  const header = found.headers.find((node) => node.tagName === 'header') || found.headers[0]
  const footer = found.footers.at(-1)
  if (!header && !footer) throw new Error('HQ could not find the header or footer of this website, so it can’t make a page that matches.')
  const outer = (node) => node ? text.slice(node.sourceCodeLocation.startOffset, node.sourceCodeLocation.endOffset) : ''
  const head = []
  for (const node of found.head) {
    if (node.tagName === 'style') { if (!/data-hq-proof/.test(outer(node))) head.push(rootedCss(outer(node), base)); continue }
    const href = attribute(node, 'href')
    const url = href && new URL(href, `${base}/`)
    if (node.tagName === 'link' && /stylesheet/i.test(attribute(node, 'rel')) && !plain && url.origin === new URL(base).origin) head.push(`<style>${await inlined(url.href, get)}</style>`)
    else if (url) head.push(`<link rel="${quote(attribute(node, 'rel'))}" href="${quote(url.origin === new URL(base).origin ? url.pathname + url.search : url.href)}"${attribute(node, 'media') ? ` media="${quote(attribute(node, 'media'))}"` : ''}>`)
    else head.push(outer(node))
  }
  // Around the words: the same boxes the site puts around its own header and footer.
  const noScript = (markup) => markup.replace(/<script\b[^>]*>[\s\S]*?<\/script\s*>/gi, '')
  const around = chain(header || footer)
  const shared = header && footer ? around.filter((node) => chain(footer).includes(node)) : around
  const open = (list) => list.map((node) => `<${node.tagName}${attrs(node)}>`).join('')
  const close = (list) => [...list].reverse().map((node) => `</${node.tagName}>`).join('')
  const own = (node) => { const extra = chain(node).filter((item) => !shared.includes(item)); return node ? open(extra) + (plain ? noScript(outer(node)) : linked(noScript(outer(node)), found.ids)) + close(extra) : '' }
  const before = rooted(open(shared), base) + rooted(own(header), base)
  const after = rooted(own(footer), base) + close(shared)
  const tel = found.links.find((link) => /^tel:/i.test(link.href))
  const ask = found.links.find((link) => /quote|estimate|contact|book/i.test(`${link.href} ${link.text}`) && !/^(?:tel|mailto|sms):/i.test(link.href) && link.text)
  const asks = plain || ask ? '' : partOf(found.buttons.find((words) => /quote|estimate/i.test(words)) || '', found.ids) || found.ids.find((id) => /quote|contact|book/i.test(id))
  const number = tel?.href.replace(/^tel:/i, '').replace(/[^\d+]/g, '') || ''
  const ten = number.replace(/\D/g, '').slice(-10)
  const fixed = [header, ...chain(header)].some((node) => /(?:^|\s)fixed(?:\s|$)/.test(attribute(node || {}, 'class') || '') || /position:\s*fixed/.test(attribute(node || {}, 'style') || ''))
  return {
    base, html: attrs(found.html) || ' lang="en"', body: attrs(found.body), before, after, under: fixed,
    // Buttons that need the site's own code would do nothing here.
    head: head.join('\n') + (plain ? '' : '<style>header button,nav button{display:none!important}</style>'),
    ...(plain && { after: after + found.scripts.map((node) => rooted(outer(node), base)).join('') }),
    phone: ten.length === 10 ? { link: number, text: `(${ten.slice(0, 3)}) ${ten.slice(3, 6)}-${ten.slice(6)}` } : null,
    quote: ask ? { href: ask.href.startsWith('#') ? `/${ask.href}` : new URL(ask.href, `${base}/`).href.replace(base, '') || '/', text: 'Request a quote' } : asks ? { href: `/#${asks}`, text: 'Request a quote' } : null,
  }
}
const rootedCss = (css, base) => css.replace(/url\(\s*(["']?)(?!data:|#|[a-z]+:|\/)([^"')]+)\1\s*\)/gi, (all, q, value) => `url("${new URL(value, `${base}/`).pathname}")`)

// The new pages as files, and the site's list for Google when it is a file of its own.
export function addPages(files, images, pages, shell) {
  const folder = staticFolder(files, images)
  const made = {}
  for (const page of pages) {
    const file = `${folder}${page.path.slice(1)}index.html`
    const flat = `${folder}${page.path.slice(1, -1)}.html`
    if (file in files || flat in files) throw new Error(`This website already has a page at ${page.path}. Change the new page’s name.`)
    made[file] = livePage(shell, page)
  }
  for (const name of [`${folder}sitemap.xml`, 'sitemap.xml']) {
    const map = files[name]
    if (!map?.includes('</urlset>')) continue
    const origin = /<loc>\s*(https?:\/\/[^/<\s]+)/i.exec(map)?.[1] || shell.base
    made[name] = map.replace('</urlset>', `${pages.map((page) => `  <url><loc>${origin}${page.path}</loc></url>`).join('\n')}\n</urlset>`)
    break
  }
  return made
}

// Pages HQ added earlier, for the links on the home page.
export const madePages = (files) => Object.entries(files).flatMap(([file, source]) => {
  if (typeof source !== 'string' || !/index\.html$/.test(file)) return []
  const kind = /<meta name="hq-page" content="(\w+)">/.exec(source)?.[1]
  return kind ? [{ path: `/${file.replace(/^public\//, '').replace(/index\.html$/, '')}`, kind, label: (/<meta name="hq-label" content="([^"]*)">/.exec(source)?.[1] || '').replace(/&#(\d+);/g, (all, code) => String.fromCharCode(code)) }] : []
}).sort((a, b) => a.path.localeCompare(b.path))
