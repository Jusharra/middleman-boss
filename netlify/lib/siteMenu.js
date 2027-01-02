// The menu of a live website: reads the kind it has now, and puts in another one.
import { MENU_STYLE, placeMenu, renderMenu } from '../../src/lib/menus.js'
import { addTag, canTag } from './siteProof.js'
import { staticFolder } from './sitePages.js'

const NAV = /<nav\b[^>]*\bdata-hq-menu="(\w+)" data-tone="(\w+)"[^>]*>[\s\S]*?<\/nav>/
const SRC = '/hq-menu.js'
const isOurs = (file) => /(?:^|\/)hq-menu\.js$/.test(file)
const FILE = /^const menu = (\{.*\})$/m
const plain = (path) => path.replace(/index\.html?$/i, '').replace(/\.html?$/i, '').replace(/\/$/, '') || '/'
const pathOf = (file) => plain(`/${file.replace(/^public\//, '')}`)
const isPage = (file, source) => typeof source === 'string' && /\.html?$/i.test(file) && NAV.test(source)

// `own` is true on websites made in HQ, where the menu is part of every page.
export function findMenu(files) {
  const home = files['index.html']
  const [, style, tone] = typeof home === 'string' && NAV.exec(home) || []
  if (style) return { style, tone, own: true }
  const script = files[Object.keys(files).find(isOurs)]
  try { const kept = JSON.parse(FILE.exec(script)[1]); return { style: kept.style, tone: kept.tone, own: false } } catch { return { style: '', tone: '', own: false } }
}

const withHere = (tree, path) => {
  const mark = (item) => ({ ...item, here: !item.path.includes('#') && plain(item.path) === path })
  return { home: { here: path === '/' }, groups: tree.groups.map((group) => ({ ...group, links: group.links.map(mark) })), ends: tree.ends.map(mark) }
}

function runner(menu, place) {
  const show = () => place(menu.style ? menu.html : '')
  // The website's own code goes first, and may draw its header again later.
  const start = () => { show(); addEventListener('resize', show); new MutationObserver(() => { if (menu.style && !document.querySelector('[data-hq-menu-box]')) show() }).observe(document.body, { childList: true, subtree: true }) }
  if (document.readyState === 'complete') start()
  else addEventListener('load', start)
}
const write = (menu) => `// Made by HQ: the menu of this website. Change it in Quick Edit, under Site style.\nconst menu = ${JSON.stringify(menu).replace(/</g, '\\u003c').replace(/[\u2028\u2029]/g, ' ')}\n;(${runner})(menu, ${placeMenu})\n`

export const menuMarkup = (menu, path = '') => `<style>${MENU_STYLE}[data-hq-old]{display:none!important}</style>${renderMenu(menu, withHere(menu.tree, path))}`

export function applyMenu(files, images, menu) {
  const changed = {}
  const old = Object.keys(files).find(isOurs)
  const now = findMenu(files)
  if (menu && now.own && menu.style) {
    for (const [file, source] of Object.entries(files)) if (isPage(file, source)) changed[file] = source.replace(NAV, () => renderMenu(menu, withHere(menu.tree, pathOf(file))))
    return changed
  }
  if (menu && (menu.style || old)) {
    if (!canTag(files, SRC)) throw new Error('HQ could not find where this website’s pages end, so the menu was not changed.')
    changed[old || `${staticFolder(files, images)}hq-menu.js`] = write(menu.style ? { style: menu.style, tone: menu.tone, html: menuMarkup(menu) } : { style: '' })
  }
  // Every page loads the menu, new ones too.
  return old || Object.keys(changed).length ? { ...changed, ...addTag({ ...files, ...changed }, SRC) } : {}
}
