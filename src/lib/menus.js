// The main menu of a website, in six kinds. Each design has its own kind, line style and words, and any website can pick another kind.
// The same menu is used by the Website Builder, by Quick Edit, and on websites that were not made here.
const clean = (value, max = 120) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
const safe = (text) => clean(text, 400).replace(/[&<>"'`{}$\\]/g, (letter) => `&#${letter.charCodeAt(0)};`)

export const MENUS = {
  drop: 'Drop-down lists',
  row: 'Second row with your services',
  mid: 'Centered, with wide lists',
  panel: 'One Menu button, full-width list',
  side: 'One Menu button, side drawer',
  plain: 'Plain links to parts of the home page',
}
const TONES = ['line', 'pill', 'tab', 'caps', 'box']

// kind, line style, and what the two lists are called. No two designs share the first two.
const DESIGNS = {
  'water-heater': ['plain', 'tab', 'Services', 'Service areas'], cabinet: ['panel', 'line', 'What we make', 'Where we work'], tree: ['row', 'caps', 'Tree services', 'Towns'],
  ground: ['mid', 'tab', 'What we fix', 'Towns we cover'], remedy: ['plain', 'caps', 'How we help', 'Areas'], facility: ['row', 'line', 'Services', 'Service areas'],
  lot: ['row', 'box', 'Lot services', 'Where we work'], well: ['panel', 'pill', 'Well services', 'Where we drive'],
  sewer: ['row', 'tab', 'Our services', 'Service areas'], blasting: ['panel', 'caps', 'What we do', 'Where we go'], pest: ['mid', 'pill', 'What we treat', 'Towns we cover'],
  drywall: ['plain', 'line', 'Services', 'Areas'], tire: ['side', 'box', 'Get help', 'Where we drive'], roadside: ['row', 'pill', 'Roadside help', 'Coverage'],
  potty: ['drop', 'pill', 'What we rent', 'Delivery areas'], concrete: ['mid', 'caps', 'Our work', 'Job areas'], event: ['mid', 'line', 'For your event', 'Where we go'],
  care: ['plain', 'pill', 'How we help', 'Where we visit'], haul: ['panel', 'box', 'What we move', 'Where we go'], shine: ['drop', 'line', 'Cleaning', 'Areas'],
  visit: ['side', 'line', 'Repairs', 'Service areas'], project: ['drop', 'tab', 'What we do', 'Cities'], response: ['side', 'caps', 'Get help', 'Coverage'], blank: ['drop', 'box', 'Services', 'Locations'],
}
const number = (text) => [...String(text || '')].reduce((sum, letter) => (sum * 31 + letter.charCodeAt(0)) % 9973, 7)

// `fits` is false when a design is used for another kind of business, so its words would be wrong.
export function menuOf(design, kind = '', fits = true) {
  const [style, tone, services, areas] = DESIGNS[design] || DESIGNS.blank
  return { style: MENUS[kind] ? kind : style, tone, labels: { services: fits ? services : 'Services', areas: fits ? areas : 'Service areas' } }
}
export const autoTone = (site) => TONES[number(site) % TONES.length]

// A menu word and the part of the page it opens, such as "Book Now" and "booking".
export const partOf = (words, ids) => {
  const list = String(words).toLowerCase().split(/[^a-z\d]+/).filter((word) => word.length > 3)
  return ids.find((id) => list.some((word) => { const name = id.toLowerCase(); return name.startsWith(word) || word.startsWith(name) }))
}

// tree: { groups: [{ label, anchor, links: [{ label, path }] }], ends: [{ label, path }] }
// `draw` turns a link into markup. The builder's preview marks its links in its own way.
export function renderMenu({ style, tone }, tree, draw = (item, text) => `<a href="${safe(item.path)}"${item.here ? ' aria-current="page"' : ''}>${text}</a>`) {
  const a = (item) => draw(item, safe(item.label))
  const groups = tree.groups.filter((group) => group.links.length)
  const home = { label: 'Home', ...tree.home, path: '/' }
  const list = (group, cls = 'mn-pop') => `<details name="hq-menu"><summary>${safe(group.label)}</summary><div class="${cls}">${group.links.map(a).join('')}</div></details>`
  const ends = tree.ends.map(a).join('')
  const icon = '<i aria-hidden="true"></i>'
  const inside = {
    drop: () => `<div class="mn-bar">${a(home)}${groups.map((group) => list(group)).join('')}${ends}</div>`,
    mid: () => `<div class="mn-bar">${a(home)}${groups.map((group) => list(group, 'mn-pop mn-wide')).join('')}${ends}</div>`,
    row: () => {
      const [first, ...rest] = groups
      const shown = first?.links.slice(0, 3) || []
      const more = first && first.links.length > shown.length ? [{ ...first, label: `All ${first.links.length}` }] : []
      return `<div class="mn-bar"><div class="mn-first">${a(home)}${shown.map(a).join('')}${ends}</div>${[...more, ...rest].map((group) => list(group)).join('')}</div>`
    },
    plain: () => `<div class="mn-bar">${a(home)}${groups.map((group) => group.anchor ? a({ label: group.label, path: group.anchor }) : list(group)).join('')}${ends}</div>`,
    panel: () => `<details class="mn-all"><summary>${icon} Menu</summary><div class="mn-sheet">${groups.map((group) => `<div><strong>${safe(group.label)}</strong>${group.links.map(a).join('')}</div>`).join('')}<div>${a(home)}${ends}</div></div></details>`,
    side: () => `<details class="mn-all"><summary><span class="mn-open">${icon} Menu</span><span class="mn-close">Close ✕</span></summary><div class="mn-drawer">${a(home)}${groups.map((group) => list(group, 'mn-in')).join('')}${ends}</div></details>`,
  }[style]()
  return `<nav class="hq-menu mn-${style} mt-${tone}" data-hq-menu="${style}" data-tone="${tone}" aria-label="Main menu">${inside}</nav>`
}

export const MENU_STYLE = [
  '.hq-menu,.hq-menu *{box-sizing:border-box}.hq-menu{position:relative;font-size:14px;font-weight:700;line-height:1.3;color:inherit;text-align:left}.hq-menu a{display:block;margin:0;color:inherit;text-decoration:none;overflow-wrap:anywhere}.hq-menu details{position:relative;margin:0;padding:0;border:0;border-radius:0;background:none}.hq-menu summary{display:block;list-style:none;cursor:pointer;white-space:nowrap}.hq-menu summary::-webkit-details-marker{display:none}.hq-menu :is(a,summary):focus-visible{outline:2px solid currentColor;outline-offset:2px}',
  '.mn-bar,.mn-first{display:flex;flex-wrap:wrap;align-items:center;gap:2px 20px}.hq-menu :is(.mn-bar,.mn-first)>a,.mn-bar>details>summary{display:flex;align-items:center;min-height:40px}.mn-bar>details>summary::after,.mn-drawer summary::after{content:"\\25BE";margin-left:6px;font-size:11px}',
  '.mn-pop{position:absolute;z-index:40;top:100%;left:0;display:grid;width:max-content;min-width:190px;max-width:280px;max-height:60vh;overflow:auto;padding:8px;border:1px solid #ddd;background:#fff;color:#202723;box-shadow:0 12px 24px #0003}.hq-menu :is(.mn-pop,.mn-in) a{padding:9px 10px;font-weight:600;text-transform:none;letter-spacing:0}.hq-menu :is(.mn-pop,.mn-in,.mn-sheet,.mn-drawer) a:hover{background:#0000000d}.mn-bar>details:last-of-type .mn-pop:not(.mn-wide){left:auto;right:0}',
  // Line styles.
  '.mt-line :is(.mn-bar,.mn-first)>a:is(:hover,[aria-current]),.mt-line .mn-bar>details[open]>summary{text-decoration:underline;text-decoration-thickness:2px;text-underline-offset:6px}',
  '.mt-pill :is(.mn-bar,.mn-first)>a,.mt-pill .mn-bar>details>summary,.mt-pill .mn-all>summary{padding:0 14px;border-radius:99px}.mt-pill :is(.mn-bar,.mn-first)>a:is(:hover,[aria-current]),.mt-pill .mn-bar>details:is([open],:hover)>summary{background:#8884}.mt-pill :is(.mn-bar,.mn-first){column-gap:4px}.mt-pill .mn-pop{border-radius:14px}',
  '.mt-tab :is(.mn-bar,.mn-first)>a,.mt-tab .mn-bar>details>summary{padding:0 12px;border-top:3px solid transparent}.mt-tab :is(.mn-bar,.mn-first)>a:is(:hover,[aria-current]),.mt-tab .mn-bar>details[open]>summary{border-color:var(--accent,currentColor);background:#8882}.mt-tab :is(.mn-bar,.mn-first){column-gap:2px}',
  '.mt-caps{font-size:12px}.mt-caps :is(.mn-bar,.mn-first)>a,.mt-caps summary,.mt-caps strong{text-transform:uppercase;letter-spacing:.09em}.mt-caps :is(.mn-bar,.mn-first)>a:is(:hover,[aria-current]){box-shadow:inset 0 -2px currentColor}',
  '.mt-box :is(.mn-bar,.mn-first)>a,.mt-box .mn-bar>details>summary,.mt-box .mn-all>summary{padding:0 12px;border:1px solid;border-radius:3px;min-height:38px}.mt-box :is(.mn-bar,.mn-first){gap:6px}.mt-box :is(.mn-bar,.mn-first)>a[aria-current]{box-shadow:inset 0 -3px var(--accent,currentColor)}',
  // A second row, and the centered menu.
  '.mn-row{grid-column:1/-1;border-top:1px solid #8886}.mn-row .mn-first{flex:0 1 auto}.mn-mid .mn-bar{justify-content:center}.mn-mid details{position:static}.hq-menu.mn-mid .mn-wide{left:0;right:0;width:auto;max-width:none;grid-template-columns:repeat(auto-fill,minmax(190px,1fr));gap:2px 14px;padding:16px;border-top:3px solid var(--accent,#888)}',
  // One button for everything.
  '.mn-all>summary{display:flex!important;align-items:center;gap:8px;min-height:42px}.mn-all i{display:inline-block;width:18px;height:2px;margin:0 3px 0 0;vertical-align:middle;background:currentColor;box-shadow:0 6px,0 -6px}.mn-panel,.hq-menu .mn-all{position:static}',
  '.mn-sheet{position:absolute;z-index:40;top:100%;left:0;right:0;display:grid;grid-template-columns:repeat(auto-fit,minmax(190px,1fr));gap:20px 30px;max-height:75vh;overflow:auto;padding:26px max(20px,calc(50% - 530px)) 34px;border-top:3px solid var(--accent,#888);background:#fff;color:#202723;box-shadow:0 18px 30px #0003}.mn-sheet strong{display:block;margin-bottom:6px;padding:0 8px}.hq-menu .mn-sheet a{padding:9px 8px;font-weight:600}',
  '.mn-drawer{position:fixed;z-index:61;top:0;right:0;width:min(340px,88vw);height:100vh;height:100dvh;overflow:auto;padding:64px 20px 90px;background:#fff;color:#202723;box-shadow:-10px 0 30px #0004}.hq-menu .mn-drawer>a,.mn-drawer summary{display:flex;justify-content:space-between;align-items:center;min-height:48px;padding:0 6px;border-bottom:1px solid #e2e2e2;font-size:16px;white-space:normal}.mn-in{padding:4px 0 10px 8px}',
  '.mn-close{display:none}.mn-side .mn-all[open]>summary::before{content:"";position:fixed;z-index:60;top:0;left:0;width:100vw;height:100vh;background:#0008}.mn-side .mn-all[open]>summary .mn-open{visibility:hidden}.mn-side .mn-all[open]>summary .mn-close{display:block;position:fixed;z-index:62;top:14px;right:22px;color:#202723;font-size:15px;line-height:36px}',
  // How the websites made here lay out their header around each kind.
  '.site-header{position:relative}.site-header :is(.mn-pop,.mn-sheet){z-index:8}.site-header .wrap{position:static}.site-header .wrap:has(.mn-mid){grid-template-columns:1fr auto 1fr;padding-bottom:4px}.site-header .wrap:has(.mn-mid) .brand{grid-column:2;grid-row:1}.site-header .wrap:has(.mn-mid)>:is(.call,.quote-link){grid-column:3;grid-row:1}.site-header .mn-mid{grid-column:1/-1;grid-row:2}.site-header .mn-row{grid-row:2}.site-header .wrap:has(.mn-row){grid-template-columns:minmax(0,1fr) auto;padding-bottom:4px}.site-header .mn-all{justify-self:end}',
  '@media(max-width:780px){.site-header .wrap:has(.mn-bar){grid-template-columns:minmax(0,1fr) auto}.site-header .wrap:has(.mn-bar) .brand{grid-column:1}.site-header .wrap:has(.mn-bar)>:is(.call,.quote-link){grid-column:2}.site-header .hq-menu:has(.mn-bar){grid-column:1/-1;grid-row:2}.hq-menu{font-size:13px}.mn-bar,.mn-first{column-gap:14px}.hq-menu .mn-bar>details{position:static}.hq-menu .mn-bar .mn-pop{left:0;right:0;width:auto;max-width:none}.mn-row .mn-first{flex:1 1 100%;flex-wrap:nowrap;overflow-x:auto;scrollbar-width:none}.mn-row .mn-first a{white-space:nowrap}}',
  '@media(max-width:540px){.site-header .wrap:has(.mn-all){grid-template-columns:1fr auto}.site-header .wrap:has(.mn-all) .brand{grid-column:1/-1}.site-header .wrap:has(.mn-all)>:is(.call,.quote-link){grid-column:1;grid-row:2;justify-self:start}.site-header .wrap:has(.mn-all) .hq-menu{grid-column:2;grid-row:2}.mn-bar>*{min-height:42px}}',
].join('')

// What the browser sent, checked before it goes on a website.
const goodPath = (path) => typeof path === 'string' && /^\/(?!\/)[\w./%#~-]{0,300}$/.test(path)
export function readMenu(menu) {
  if (!menu?.style) return { style: '' }
  const links = (list, max) => (Array.isArray(list) ? list.slice(0, max) : []).filter((item) => goodPath(item?.path) && clean(item.label)).map((item) => ({ label: clean(item.label, 80), path: item.path }))
  const tree = {
    groups: (Array.isArray(menu.tree?.groups) ? menu.tree.groups.slice(0, 6) : []).filter((group) => clean(group?.label)).map((group) => ({ label: clean(group.label, 60), anchor: goodPath(group.anchor) ? group.anchor : '', links: links(group.links, 80) })),
    ends: links(menu.tree?.ends, 10),
  }
  if (!MENUS[menu.style] || !(tree.groups.some((group) => group.links.length) || tree.ends.length)) throw new Error('HQ could not read the menu. Reload the editor and try again.')
  return { style: menu.style, tone: TONES.includes(menu.tone) ? menu.tone : 'line', tree }
}

// What belongs in the menu of a live website: its pages, and what its own menu already led to.
export function liveTree(html, pages, { service = [], cities = [], made = [], nameOf }) {
  const doc = new DOMParser().parseFromString(html, 'text/html')
  const text = (node) => clean(node.textContent)
  const plain = (path) => path.replace(/index\.html?$/i, '').replace(/\.html?$/i, '').replace(/\/$/, '') || '/'
  const named = new Map()
  for (const link of doc.querySelectorAll('a[href]')) {
    const path = plain((link.getAttribute('href') || '').replace(/^https?:\/\/[^/]+/, '').split('#')[0])
    const label = clean((link.querySelector('h2,h3,h4,strong') || link).textContent)
    if (path.startsWith('/') && path !== '/' && label.length > 2 && label.length <= 42 && !/more|view|see|read|→|\d{3}.?\d{4}/i.test(label) && !named.has(path)) named.set(path, label)
  }
  const sentence = (label) => label.replace(/^./, (letter) => letter.toUpperCase())
  const link = (path) => ({ path, label: named.get(plain(path)) || sentence(nameOf(path).split(' / ').at(-1)) })
  const fresh = (kind) => made.filter((page) => page.group === kind).map((page) => ({ path: page.path, label: page.label }))
  const isCity = (path) => cities.includes(path) || /^\/(?:locations?|areas?|service-areas?|cities)\/[^/]/i.test(path)
  const isGuide = (path) => /^\/(?:guides?|blog|articles?|resources)\/[^/]/i.test(path)
  const skip = (path) => path === '/' || /privacy|terms|thank|sitemap|404|sample|accessib/i.test(path)
  const places = pages.filter((path) => isCity(path) && !skip(path) && path.split('/').filter(Boolean).length < 3)
  const services = service.filter((path) => !isCity(path) && !skip(path))
  const guides = pages.filter((path) => isGuide(path) && !skip(path))
  const rest = pages.filter((path) => !skip(path) && !isCity(path) && !isGuide(path) && !services.includes(path) && path.split('/').filter(Boolean).length < 2)
  const contact = rest.find((path) => /contact/i.test(path))
  const ids = [...doc.querySelectorAll('section[id],div[id],form[id]')].map((node) => node.id).filter((id) => /^[a-z][\w-]*$/i.test(id) && !/^(?:root|app|__next)$/.test(id))
  const anchor = (...words) => { const id = words.map((word) => partOf(word, ids)).find(Boolean); return id ? `/#${id}` : '' }
  const groups = [
    { label: 'Services', anchor: anchor('services'), links: [...services.map(link), ...fresh('service')] },
    { label: 'Service areas', anchor: anchor('areas', 'locations', 'cities'), links: [...places.map(link), ...fresh('location')] },
    { label: 'Guides', anchor: '', links: [...guides.map(link), ...fresh('article')] },
    { label: 'More', anchor: '', links: [...rest.filter((path) => path !== contact && !/^\/(?:services?|locations?|areas?|service-areas?|cities|guides?|blog)\/?$/i.test(path)).map(link), ...fresh('extra')] },
  ].map((group) => ({ ...group, links: group.links.slice(0, 80) }))
  // Parts of the home page that the old menu opened, such as "Get a quote".
  const taken = new Set([...groups.flatMap((group) => group.links.map((item) => plain(item.path))), '/'])
  const used = new Set(groups.filter((group) => group.links.length).map((group) => group.anchor))
  const ends = []
  const head = [...doc.querySelectorAll('header,nav')].find((node) => !node.closest('main,article,footer'))
  for (const item of head?.querySelectorAll('a,button') || []) {
    const label = text(item)
    const href = (item.getAttribute('href') || '').replace(/^https?:\/\/[^/]+/, '')
    if (!label || label.length > 24 || /^home$/i.test(label) || /^(?:tel|mailto|sms):/i.test(href) || item.querySelector('img')) continue
    const id = href.includes('#') ? href.split('#')[1] : item.tagName === 'BUTTON' ? partOf(label, ids) : ''
    const path = id ? `/#${id}` : href.startsWith('/') ? href : ''
    if (!goodPath(path) || path === '/' || used.has(path) || (!id && taken.has(plain(path))) || ends.some((other) => other.path === path || other.label === label) || ends.length > 5) continue
    ends.push({ label, path })
  }
  if (contact && !ends.some((item) => /contact/i.test(item.label))) ends.push({ label: 'Contact', path: contact })
  return { groups: groups.filter((group) => group.links.length), ends }
}

// Puts a menu in the header of a page, in place of the one it has. It runs inside the website and in the editor's picture of it,
// so it must not use anything from outside. Without markup, the page gets its own menu back.
export function placeMenu(markup) {
  const ours = document.querySelector('[data-hq-menu-box]')
  const narrow = innerWidth <= 780
  if (markup && ours?.hqMenu === markup && ours.hqNarrow === narrow) return
  if (ours?.hqRoom) document.body.style.paddingTop = ''
  if (!markup) {
    ours?.remove()
    document.querySelectorAll('[data-hq-old]').forEach((node) => node.removeAttribute('data-hq-old'))
    return
  }
  ours?.remove()
  const outside = (node) => !node.closest('main,article,section,footer,[data-hq-menu-box]')
  const head = [...document.querySelectorAll('header')].find(outside) || [...document.querySelectorAll('nav')].find(outside)
  if (!head) return
  const box = document.createElement('div')
  box.setAttribute('data-hq-menu-box', '')
  box.innerHTML = markup
  box.hqMenu = markup
  box.hqNarrow = narrow
  // On a phone a row of words needs a line of its own.
  const wide = box.querySelector(narrow ? '.mn-bar' : '.mn-row,.mn-mid')
  let old = [...head.querySelectorAll('nav,[role=navigation]')]
  if (!old.length) {
    const many = [...head.querySelectorAll('ul,div')].filter((node) => [...node.querySelectorAll('a,button')].filter((item) => !/^tel:/i.test(item.getAttribute('href') || '') && !item.querySelector('img')).length > 2 && !node.querySelector('img,a[href^="tel:"]'))
    old = many.slice(0, 1)
  }
  const buttons = [...head.querySelectorAll('button,[role=button],label')].filter((node) => /menu|navigation|burger|toggle/i.test(`${node.getAttribute('aria-label') || ''} ${node.className?.baseVal ?? node.className} ${node.id}`) || (!node.textContent.trim() && node.querySelector('svg,span,i')))
  const first = old[0]
  const words = [...(first || head).querySelectorAll('a,button')].find((node) => node.textContent.trim())
  const ink = words && getComputedStyle(words).color
  for (const node of [...old, ...buttons]) node.setAttribute('data-hq-old', '')
  if (wide) {
    box.style.cssText = 'flex:1 0 100%;grid-column:1/-1;width:100%;max-width:1200px;margin:0 auto;padding:0 20px;box-sizing:border-box'
    if (getComputedStyle(head).display === 'flex') head.style.flexWrap = 'wrap'
    head.append(box)
  } else if (first) first.after(box)
  else head.append(box)
  if (ink) box.style.color = ink
  const look = getComputedStyle(head)
  if (wide && look.position === 'fixed') { box.hqRoom = true; document.body.style.paddingTop = `${box.offsetHeight}px` }
  if (look.position === 'static') head.style.position = 'relative'
  if (look.zIndex === 'auto') head.style.zIndex = '30'
}
