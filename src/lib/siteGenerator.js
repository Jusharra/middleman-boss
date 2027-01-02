import { MENU_STYLE, menuOf, renderMenu } from './menus.js'
import { draftProof, factsBlock, pageWork, PROOF_STYLE, reviewBlock, workBlock } from './proof.js'
import { socialList } from './social.js'
import { webAddress } from './url.js'
import { publishablePages } from './cityPages.js'
import { generatedSiteDesigns } from './generatedSiteDesigns.js'
import { serviceIcon } from './serviceIcons.js'
import { tradeDesign, tradeLooks, tradePalettes } from './tradeLooks.js'
import templatePhotos from './templatePhotos.json' with { type: 'json' }

const waterHeaterKeyword = /\b(?:water[\s-]+heaters?|hot[\s-]+water)\b/i
const cabinetKeyword = /\bcabinet(?:s|ry)?\b/i
const treeKeyword = /\b(?:tree[\s-]+(?:removal|trimming|pruning|services?)|arborist|stump grinding)\b/i

export const templates = [
  {
    id: 'water-heater',
    name: 'Appliance Heroes · Water heaters',
    label: 'Repair and replacement',
    categories: ['Business', 'Layouts'],
    palette: 'evergreen',
    layout: 'split',
    matches: waterHeaterKeyword,
    headline: (place) => `Water heater repair and replacement in ${place}`,
    intro: 'Has the hot water stopped, or is there water around the tank? Tell us what changed and whether your unit runs on gas or electricity.',
    services: [
      { title: 'Water Heater Repair', text: 'Describe the issue, the age of your unit, and whether it is leaking or has stopped heating. Ask what your visit will include.' },
      { title: 'Water Heater Replacement', text: 'Ask about compatible sizes, fuel types, and what removal and installation include before choosing a replacement.' },
    ],
    faq: { question: 'Should I repair or replace my water heater?', answer: 'Ask for an assessment of the issue, the age of the unit, and the cost of repair compared with replacement.' },
  },
  {
    id: 'cabinet', name: 'Cabinet Studio', label: 'Cabinet design and installation',
    categories: ['Business', 'Layouts'], palette: 'brick', layout: 'project', matches: cabinetKeyword,
    headline: () => 'Custom cabinets built around your kitchen',
    intro: 'Plan a kitchen with storage that fits the way you cook. Share room measurements or a few photos to start a conversation about layout, finishes, and installation.',
    services: [
      { title: 'Cabinet Design', text: 'Start with room dimensions, appliance locations, and what you want your storage to do.' },
      { title: 'Cabinet Installation', text: 'Share details about existing cabinetry, room access, and the finish you have in mind.' },
    ],
    faq: { question: 'What should I share for a cabinet estimate?', answer: 'Include room dimensions, the appliances you plan to keep, and any photos or drawings you have.' },
  },
  {
    id: 'tree', name: 'Tree Service', label: 'Tree removal, pruning, and stump grinding',
    categories: ['Business', 'Layouts'], palette: 'canopy', layout: 'canopy', matches: treeKeyword,
    headline: (place, keyword) => `${keyword} in ${place}`,
    intro: 'Tell us about the tree, how close it is to buildings, and whether equipment can reach it. Include a photo taken from a safe spot if you have one.',
    services: [
      { title: 'Tree Removal', text: 'Share the approximate size, condition, and access around the tree.' },
      { title: 'Tree Trimming', text: 'Describe the branches you are concerned about and what is directly below them.' },
      { title: 'Stump Grinding', text: 'Include the width of the stump and the narrowest access point to the yard.' },
    ],
    faq: { question: 'What details help with a tree removal estimate?', answer: 'The tree’s approximate height, nearby buildings, and the width of the access path all help.' },
  },
  ...tradeLooks,
  { id: 'project', name: 'Project Showcase', label: 'Work customers want to see first', categories: ['Business', 'Layouts'], palette: 'brick', layout: 'project' },
  { id: 'response', name: 'Quick Response', label: 'Roadside and other call-first services', categories: ['Business', 'Landing'], palette: 'midnight', layout: 'response' },
  { id: 'blank', name: 'Start from scratch', label: 'Add your own service content', categories: ['Custom'], palette: 'slate', layout: 'starter' },
]

export const palettes = {
  evergreen: { name: 'Evergreen', ink: '#132c31', header: '#132f33', hero: '#123439', tint: '#24524c', light: '#f9faf6', accent: '#f1ba63' },
  brick: { name: 'Clay & cream', ink: '#37251e', header: '#38251d', hero: '#f0d8c6', tint: '#faf0e4', light: '#fcf6ec', accent: '#a3442c', paper: true },
  midnight: { name: 'Midnight & amber', ink: '#18263f', header: '#121c30', hero: '#15243d', tint: '#26395a', light: '#f6f8fc', accent: '#f9c450' },
  slate: { name: 'Slate & blue', ink: '#1d2e45', header: '#203047', hero: '#243751', tint: '#375771', light: '#f5f8fc', accent: '#c1ddfb' },
  canopy: { name: 'Olive & linen', ink: '#202b1b', header: '#26331f', hero: '#eae4d5', tint: '#eee9df', light: '#f9f6ed', accent: '#d4ad68' },
  ...tradePalettes,
}

export function suggestedTemplate(keyword) {
  return templates.find((template) => template.matches?.test(keyword))
}

function resolveTemplate(templateId, keyword) {
  if (templateId === 'project' && cabinetKeyword.test(keyword)) return suggestedTemplate(keyword)
  return templates.find((template) => template.id === templateId) ?? templates.at(-1)
}

export function templatePhoto(template, keyword) {
  return template.matches?.test(keyword) ? templatePhotos[template.id] : ''
}

export const slugify = (value) => String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]
))
const sentence = (value) => { const text = String(value ?? '').trim(); return text && text[0].toUpperCase() + text.slice(1) }
const digits = (value) => String(value ?? '').replace(/\D/g, '')

// The home page heading names the service, the place and the brand, unless the brand already says the service.
function homeHeading({ name, keyword }, place) {
  const heading = `${sentence(keyword)} in ${place}`
  return !name || slugify(name).includes(slugify(keyword)) ? heading : `${heading} by ${name}`
}

export const homeIntro = ({ city, state }) => `Tell us what you need and where you are in ${city}, ${state}.`

// `planned` is the list of service pages for the niche. Without it, the site starts with the template's own few.
export function newDraft(brief, templateId, id, planned) {
  const template = resolveTemplate(templateId, brief.keyword)
  const place = `${brief.city}, ${brief.state}`
  const niche = template.matches?.test(brief.keyword) ? template : null
  const services = planned?.length ? planned : niche?.services || [{ title: sentence(brief.keyword), text: '' }]
  return {
    id,
    templateId: template.id,
    name: brief.name,
    nicheId: brief.nicheId,
    city: brief.city,
    state: brief.state,
    keyword: brief.keyword,
    domain: brief.domain,
    phone: brief.phone,
    territoryId: `${id}:${slugify(place)}`,
    headline: niche ? niche.headline(place, sentence(brief.keyword)) : homeHeading(brief, place),
    intro: niche?.intro || homeIntro(brief),
    coverage: '',
    callText: 'Call for help',
    quoteText: 'Request a quote',
    palette: template.palette,
    businessAddress: '',
    social: {},
    showAddress: false,
    pagePhones: {},
    logo: '',
    locations: [],
    pageContent: {},
    services: services.map((service, index) => ({ ...service, id: `service-${index + 1}` })),
    faq: niche?.faq || { question: '', answer: '' },
    gallery: [],
    testimonial: { quote: '', credit: '', source: '' },
    project: { title: '', caption: '', before: '', after: '' },
    photo: '',
    brand: {},
    launch: { areas: '', notes: '', facts: [] },
    extraPages: [],
  }
}

export function cloneDraft(source, brief, id) {
  const draft = newDraft({ ...brief, nicheId: source.nicheId, keyword: source.keyword, domain: '', phone: '' }, source.templateId, id)
  return {
    ...draft,
    clonedFrom: source.id,
    palette: source.palette,
    headline: draft.templateId === 'cabinet' ? `Cabinet design and installation in ${brief.city}` : draft.headline,
    services: source.services.map(({ title, group }, index) => ({ id: `service-${index + 1}`, title, text: '', ...(group && { group }) })),
    faq: { question: '', answer: '' },
  }
}

// Pages that are neither a service nor a city: financing, pricing, and guides that answer a longer question.
function extraPages(draft, taken) {
  const used = new Set(taken)
  return (draft.extraPages || []).map((extra) => {
    const article = extra.kind === 'article'
    const base = `${article ? 'guides/' : ''}${slugify(extra.title) || 'page'}`
    let path = `/${base}/`
    for (let suffix = 2; used.has(path); suffix++) path = `/${base}-${suffix}/`
    used.add(path)
    return { id: extra.id, label: extra.title, path, extra, group: article ? 'article' : 'extra' }
  })
}

export function generatedPages(draft) {
  const city = slugify(`${draft.city}-${draft.state}`) || 'launch-city'
  const mainLocation = { city: draft.city, state: draft.state, territoryId: draft.territoryId }
  const locations = [
    { ...mainLocation, id: 'city', path: `/${city}/` },
    ...(draft.locations || []).map((location) => ({
      ...location,
      territoryId: `${draft.id}:${location.id}`,
      path: `/${slugify(`${location.city}-${location.state}`)}/`,
    })),
  ]
  const used = new Set()
  const services = draft.services.map((service) => {
    const base = slugify(service.title) || 'service'
    let slug = base
    for (let suffix = 2; used.has(slug); suffix++) slug = `${base}-${suffix}`
    used.add(slug)
    return { service, slug }
  })
  const extras = extraPages(draft, [...locations.map((location) => location.path), '/services/', '/contact/', '/thank-you/', '/assets/', '/guides/']).map((page) => ({ ...page, ...mainLocation }))
  return named(draft, [
    { id: 'home', label: 'Homepage', path: '/', ...mainLocation },
    ...locations.map((location) => ({ ...location, label: `${location.city}, ${location.state}`, group: 'location' })),
    ...services.map(({ service, slug }) => ({ id: service.id, label: service.title, path: `/services/${slug}/`, service, group: 'service', ...mainLocation })),
    ...locations.filter((location) => location.servicePages).flatMap((location) => services.map(({ service, slug }) => ({
      id: `${location.id}:${service.id}`, locationId: location.id, label: `${service.title} in ${location.city}`,
      path: `${location.path}${slug}/`, service, group: 'city-service',
      city: location.city, state: location.state, territoryId: location.territoryId,
    }))),
    ...extras,
    ...(extras.some((page) => page.group === 'article') ? [{ id: 'guides', label: 'Guides', path: '/guides/', ...mainLocation }] : []),
    { id: 'contact', label: 'Contact', path: '/contact/', ...mainLocation },
  ])
}

// Gives every page its own heading and browser title, so no two pages compete for the same search.
function named(draft, pages) {
  const used = new Set()
  const pick = (options) => {
    const choices = options.filter(Boolean)
    const heading = choices.find((text) => !used.has(slugify(text))) || choices.at(-1)
    used.add(slugify(heading))
    return heading
  }
  return pages.map((page) => {
    const place = `${page.city}, ${page.state}`
    const own = page.group && draft.pageContent?.[page.id]?.headline?.trim()
    if (own) used.add(slugify(own))
    const heading = own || (page.id === 'home' ? pick([draft.headline])
      : page.id === 'contact' ? pick([`Contact ${draft.name}`])
      : page.id === 'guides' ? pick([`${sentence(draft.keyword)} guides and answers`])
      : page.id === 'city' ? pick([`${sentence(draft.keyword)} service area in and around ${place}`])
      : page.group === 'extra' || page.group === 'article' ? pick([sentence(page.extra.title), `${sentence(page.extra.title)} in ${place}`, `${sentence(page.extra.title)}: ${draft.name}`])
      : page.group === 'location' ? pick([`${sentence(draft.keyword)} in ${place}`, `Local service in ${place}`])
      : pick([`${sentence(page.service.title)} in ${place}`, `What to expect from ${page.service.title.toLowerCase()} in ${place}`, `${sentence(page.service.title)} in ${place}: ${page.path.split('/').at(-2).replace(/-/g, ' ')}`]))
    if (page.id === 'home') used.add(slugify(`${draft.keyword} in ${place}`))
    const brand = ` by ${draft.name}`
    const base = heading.endsWith(brand) ? heading.slice(0, -brand.length) : heading
    const title = draft.pageContent?.[page.id]?.title?.trim() || (page.id === 'home' && !base.toLowerCase().includes(page.city.toLowerCase()) ? `${base} in ${place}` : base)
    return { ...page, heading, title }
  })
}

// Google cuts long titles, so the brand name is added only where it fits.
export const TITLE_MAX = 62
export function pageTitle(draft, page) {
  const own = draft.pageContent?.[page.id]?.title?.trim()
  if (own) return own
  const withBrand = `${page.title} | ${draft.name}`
  const branded = page.id === 'contact' || slugify(page.title).includes(slugify(draft.name))
  return branded || withBrand.length > TITLE_MAX + 8 ? page.title : withBrand
}
const shorten = (text, max) => { const clean = String(text || '').replace(/\s+/g, ' ').trim(); return clean.length <= max ? clean : `${clean.slice(0, max - 1).replace(/\s+\S*$/, '').replace(/[,;:]$/, '')}…` }

const quoted = (text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
// Turns the first mention of another page's subject into a link to it, a few times per page.
export function linkMentions(text, targets, link, used) {
  const open = targets.filter((item) => !used.has(item.page.id)).sort((a, b) => b.words.length - a.words.length)
  if (!open.length || used.size >= 6) return escape(text)
  const match = new RegExp(`(?<![\\w-])(?:${open.map((item) => quoted(item.words)).join('|')})(?![\\w-])`, 'i').exec(text)
  if (!match) return escape(text)
  const { page } = open.find((item) => item.words.toLowerCase() === match[0].toLowerCase())
  used.add(page.id)
  return escape(text.slice(0, match.index)) + link(page, escape(match[0])) + linkMentions(text.slice(match.index + match[0].length), targets, link, used)
}

export function pagePhone(draft, pageId) {
  return (draft.pagePhones?.[pageId] || '').trim() || (draft.phone || '').trim()
}

export function testAttribution(draft, pageId, kind) {
  const page = generatedPages(draft).find((item) => item.id === pageId)
  if (!page || !['quote', 'call'].includes(kind)) return null
  const trackingNumber = pagePhone(draft, pageId)
  if (kind === 'call' && !/^1?\d{10}$/.test(digits(trackingNumber))) return null
  return {
    kind, siteId: draft.id, territoryId: page.territoryId,
    city: `${page.city}, ${page.state}`, sourcePath: page.path,
    ...(kind === 'call' && { trackingNumber }),
  }
}

const styles = `
*{box-sizing:border-box}
:root{color:var(--ink);background:var(--light);font:15px/1.55 system-ui,sans-serif}
body{margin:0}a{color:inherit}h1,h2,h3,p{margin:0}h1,h2{font-family:Georgia,serif;font-weight:600;line-height:1.05}
header,footer{background:var(--header);color:#fff}.wrap{max-width:1120px;margin:auto;padding:0 30px}
header .wrap{min-height:76px;display:flex;justify-content:space-between;align-items:center;gap:20px}
.brand{display:flex;gap:10px;align-items:center;text-decoration:none;font-weight:750;line-height:1.25}.brand img{width:auto;max-width:112px;height:44px;object-fit:contain;background:#fff;border-radius:5px;padding:3px}.monogram{display:grid;place-items:center;background:var(--accent);color:var(--on-accent);border-radius:10px;width:38px;height:38px;flex:none;font-family:Georgia,serif;font-size:22px}
.call,.primary{display:inline-flex;align-items:center;justify-content:center;padding:10px 15px;border-radius:7px;background:var(--accent);color:var(--on-accent);font-weight:750;text-decoration:none;border:0;cursor:pointer;font-size:13px;white-space:nowrap}
.hero{background:linear-gradient(120deg,var(--hero),var(--tint));color:var(--on-hero);padding:49px 0 54px}.hero .wrap{display:grid;grid-template-columns:minmax(0,1.25fr) minmax(0,.85fr);align-items:start;gap:32px}
.location{display:block;font-size:12px;letter-spacing:.08em;text-transform:uppercase;margin-bottom:13px;opacity:.86}.hero h1{font-size:clamp(34px,5.6vw,67px);text-wrap:balance}.hero p{margin:15px 0;max-width:39ch}.hero img{display:block;max-width:100%;max-height:210px;border-radius:10px;object-fit:cover;margin-top:20px}
form{padding:17px;background:#fff;border-radius:12px;color:var(--ink);display:grid;gap:9px}form h2{font-size:25px}form label{display:grid;gap:3px;font-size:12px;font-weight:650}input,select,textarea{font:inherit;color:inherit;min-width:0;border:1px solid #c8d6d1;border-radius:6px;padding:7px 9px;background:#fff}textarea{resize:vertical}form small{color:#516661}form [role=status]:empty{display:none}
.section{padding:35px 0}.section h2{font-size:31px;margin-bottom:16px}.section p{max-width:65ch}.links,.projects{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.service,details,.evidence{display:block;padding:15px;border:1px solid #d9e3db;border-radius:9px;background:#fff}.service{text-decoration:none}.service h3{font-size:15px}.service p{font-size:13px;margin-top:6px;color:#4f635f}.service:hover{border-color:#34816d}summary{cursor:pointer}details p{margin-top:7px}.projects figure{margin:0}.projects img{width:100%;height:150px;object-fit:cover;border-radius:5px}blockquote{margin:0 0 8px}
.areas{display:flex;flex-wrap:wrap;gap:8px}.areas a{padding:7px 11px;border:1px solid #d9e3db;border-radius:7px;background:#fff}
.trap{position:absolute;left:-9999px;height:1px;overflow:hidden}.facts{padding-left:18px;max-width:65ch;display:grid;gap:6px;margin:0}details+details{margin-top:8px}
footer{padding:23px 0;font-size:13px}footer .wrap{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap}footer nav{display:flex;flex-wrap:wrap;gap:16px}
.crumbs{padding-top:16px;font-size:12px;opacity:.8}.icon{display:block;color:var(--ink);margin-bottom:9px}.group-name{font-weight:700;margin:20px 0 10px}.section h2+.group-name{margin-top:0}summary h3{display:inline;font:inherit;font-weight:650}.section p+p{margin-top:10px}.gallery{grid-template-columns:repeat(auto-fit,minmax(190px,1fr))}.quick-bar{display:none}
.spot{margin:12px 0;padding:18px;border:2px dashed #c9a24d;border-radius:10px;opacity:.85}
address{font-style:normal;line-height:1.7}footer address a{color:inherit}.touch{display:grid;grid-template-columns:repeat(auto-fit,minmax(min(100%,240px),1fr));gap:18px 30px}.touch dl{margin:0}.touch dt{font-weight:700}.touch dd{margin:0 0 10px}
.edit{background:#fff5d8;border:0;border-radius:5px;padding:4px 8px;color:#342302;cursor:pointer;font:600 11px system-ui;margin:0 0 7px}
.project .monogram{border-radius:0}
.response h1,.response h2,.response .monogram{font-family:system-ui,sans-serif;font-weight:850;letter-spacing:-.035em}.response header{position:sticky;top:0;z-index:2}
@media(max-width:590px){body{padding-bottom:58px}.quick-bar{position:fixed;inset:auto 0 0;z-index:9;display:flex;box-shadow:0 -2px 12px #0003}.quick-bar a{flex:1;padding:17px 8px;text-align:center;font-weight:750;text-decoration:none;background:var(--accent);color:var(--on-accent)}.quick-bar a+a{background:var(--ink);color:#fff}.wrap{padding:0 17px}header .wrap{min-height:62px;gap:9px}.call{padding:8px 9px}.hero{padding:24px 0 29px}.hero .wrap,.links{grid-template-columns:1fr;gap:16px}.hero h1{font-size:36px}.section{padding:24px 0}}
`

const image = (src, alt, className = '') => /^data:image\/(?:png|jpeg|webp);base64,[a-z0-9+/=]+$/i.test(src)
  ? `<img src="${escape(src)}" alt="${escape(alt)}"${className ? ` class="${className}"` : ''}>` : ''

function previewScript(id) {
  const channel = JSON.stringify(id).replace(/</g, '\\u003c')
  return `<script>
const send = (kind, value) => parent.postMessage({ builder: ${channel}, kind, value }, '*');
document.addEventListener('click', event => {
  const control = event.target.closest('[data-edit],[data-page],[data-call],[data-quote-link]');
  if (!control) return;
  event.preventDefault();
  const part = control.dataset.part && document.getElementById(control.dataset.part);
  if (part) part.scrollIntoView();
  else if (control.dataset.edit) send('edit', control.dataset.edit);
  else if (control.dataset.page) send('page', control.dataset.page);
  else if (control.hasAttribute('data-quote-link')) document.querySelector('#quote').scrollIntoView();
  else {
    document.querySelector('#call-feedback').textContent = 'Test call recorded in HQ.';
    send('call');
  }
});
document.querySelector('form').addEventListener('submit', event => {
  event.preventDefault();
  document.querySelector('#quote-status').textContent = 'Test request recorded in HQ.';
  send('quote');
});
</script>`
}

// Only what the owner typed in Brand facts is ever shown as a fact about the business.
export const brandFields = [
  ['years', 'In business', 'Since 2014, or 12 years'],
  ['jobs', 'Jobs done', 'About 400 jobs'],
  ['license', 'License and insurance', 'License number, or insured up to an amount'],
  ['guarantee', 'Our promise', 'What happens if the work is not right'],
  ['hours', 'Hours', 'Monday to Saturday, 7 AM to 6 PM'],
  ['different', 'What makes us different', 'What you do that others skip'],
  ['opinion', 'How we see it', 'Your honest opinion about this kind of work'],
]
export const brandFacts = (brand) => brandFields.map(([key, label]) => [label, String(brand?.[key] || '').trim()]).filter(([, text]) => text)

// The pages above this one, home first.
const trailOf = (page, pages) => {
  const above = page.group === 'article' ? 'guides' : page.locationId
  return [pages[0], ...pages.filter((item) => item.id === above), ...(page.id === 'home' ? [] : [page])]
}

// Tells search engines who the business is, which service a page covers and where it sits on the site.
function structuredData(draft, page, pages, { base, phone, description }) {
  const business = {
    '@type': 'LocalBusiness', '@id': `${base}/#business`, name: draft.name, url: `${base}/`,
    ...(phone.length >= 10 && { telephone: `+${phone.length === 10 ? '1' : ''}${phone}` }),
    ...(draft.showAddress && draft.businessAddress?.trim() && { address: draft.businessAddress.trim() }),
    ...(socialList(draft.social).length && { sameAs: socialList(draft.social).map((item) => item.url) }),
    areaServed: pages.filter((item) => item.group === 'location').map((item) => `${item.city}, ${item.state}`),
    knowsAbout: [draft.keyword, ...pages.filter((item) => item.group === 'service').map((item) => item.label)],
  }
  const trail = trailOf(page, pages)
  const graph = [business,
    ...(page.id === 'home' ? [{ '@type': 'WebSite', name: draft.name, url: `${base}/`, publisher: { '@id': business['@id'] } }] : []),
    ...(page.group === 'article' ? [{ '@type': 'Article', headline: page.heading, description, url: base + page.path, about: pages.find((item) => item.id === page.extra.serviceId)?.label || draft.keyword, author: { '@id': business['@id'] }, publisher: { '@id': business['@id'] } }] : []),
    ...(page.service ? [{ '@type': 'Service', name: page.service.title, description, areaServed: `${page.city}, ${page.state}`, provider: { '@id': business['@id'] }, url: base + page.path }] : []),
    ...(trail.length > 1 ? [{ '@type': 'BreadcrumbList', itemListElement: trail.map((item, index) => ({ '@type': 'ListItem', position: index + 1, name: item.id === 'home' ? 'Home' : item.label, item: base + item.path })) }] : [])]
  return `<script type="application/ld+json">${JSON.stringify({ '@context': 'https://schema.org', '@graph': graph }).replace(/</g, '\\u003c')}</script>`
}

export function renderGeneratedPage(draft, page, { preview = false, pages = generatedPages(draft), forms = false } = {}) {
  const template = resolveTemplate(draft.templateId, draft.keyword)
  const palette = Object.hasOwn(palettes, draft.palette) ? draft.palette : template.palette
  const colors = palettes[palette]
  const theme = `:root{--ink:${colors.ink};--header:${colors.header};--hero:${colors.hero};--tint:${colors.tint};--light:${colors.light};--accent:${colors.accent};--on-accent:${colors.paper ? '#fff' : '#192e30'};--on-hero:${colors.paper ? colors.ink : '#fff'}}`
  const contact = pages.find((item) => item.id === 'contact')
  const place = `${page.city}, ${page.state}`
  const localContent = draft.pageContent?.[page.id] || {}
  const title = page.heading
  const description = page.id === 'thanks' ? 'Your request is in. We will use the details you sent to get back to you.'
    : page.id === 'guides' ? `Plain answers to what people ask about ${String(draft.keyword).toLowerCase()} before they hire someone.`
    : page.id === 'contact' ? `Call or ask for a quote for service in ${place}.`
    : page.group ? localContent.intro || page.service?.text || page.extra?.text || (page.id === 'city' ? draft.intro : '') : draft.intro
  const coverage = page.group ? localContent.coverage || (page.id === 'city' ? draft.coverage : '') : draft.coverage
  const project = page.group ? localContent.project || {} : draft.project
  const typedPhone = pagePhone(draft, page.id)
  const phone = digits(typedPhone)
  const displayPhone = /^\d{10}$/.test(typedPhone) ? typedPhone.replace(/(\d{3})(\d{3})(\d{4})/, '($1) $2-$3') : typedPhone
  const callable = /^1?\d{10}$/.test(phone)
  const publicAddress = draft.showAddress && draft.businessAddress?.trim() ? `<span data-nap="address">${draft.businessAddress.trim().split(/\s*\n\s*/).map(escape).join('<br />')}</span>` : ''
  // Shown only when the owner typed it in for customers. The address that gets the requests is never in the page.
  const publicEmail = draft.publicEmail?.trim() ? `<a data-nap="email" href="mailto:${escape(draft.publicEmail.trim())}">${escape(draft.publicEmail.trim())}</a>` : ''
  const social = socialList(draft.social).map((item) => `<a href="${escape(item.url)}" target="_blank" rel="me noopener">${item.name}</a>`).join(' · ')
  const base = webAddress(draft.domain)
  const edit = (key, label) => preview ? `<button type="button" class="edit" data-edit="${key}">Edit ${label}</button>` : ''
  const link = (target, text, extra = '') => `<a href="${target.path}" ${preview ? `data-page="${escape(target.id)}"` : ''} ${extra}>${text}</a>`
  const callLink = (text, style = '') => callable ? `<a ${style} href="tel:+${phone.length === 10 ? '1' : ''}${phone}" ${preview ? 'data-call' : ''}>${escape(text)}</a>` : ''
  const call = callLink(draft.callText || 'Call for help', 'class="call"')
  // NAP: the same name, address, phone and email in every footer and on Contact. Quick Edit finds them by these labels.
  const nap = (spot) => `<address data-hq-nap="${spot}">${[`<strong data-nap="name">${escape(draft.name)}</strong>`, publicAddress, callLink(displayPhone, 'data-nap="phone"'), publicEmail, social && `<span data-nap="social">${social}</span>`].filter(Boolean).join('<br />')}</address>`
  const live = forms && !preview
  const services = pages.filter((item) => item.group === 'service')
  const articles = pages.filter((item) => item.group === 'article')
  // Netlify Forms reads these when the site goes up. Every page sends the same form.
  const hidden = { 'form-name': 'quote-request', subject: `New request from ${draft.name}`, page: page.path, city: place }
  const quote = page.id === 'thanks' ? '' : `<form id="quote"${live ? ' name="quote-request" method="post" action="/thank-you/" data-netlify="true" netlify-honeypot="bot-field"' : ''}><h2>${escape(draft.quoteText || 'Request a quote')}</h2>
    ${live ? `${Object.entries(hidden).map(([name, value]) => `<input type="hidden" name="${name}" value="${escape(value)}">`).join('')}<label class="trap" aria-hidden="true">Leave this empty<input name="bot-field" tabindex="-1" autocomplete="off"></label>` : ''}
    <label>Name<input name="name" required maxlength="100" autocomplete="name"></label>
    <label>Phone<input name="phone" type="tel" required maxlength="40" autocomplete="tel"></label>
    <label>Email (optional)<input name="email" type="email" maxlength="200" autocomplete="email"></label>
    <label>What do you need help with?<select name="service"><option>Not sure, please help me</option>${services.map((item) => `<option${item.service.id === (page.service?.id || page.extra?.serviceId) ? ' selected' : ''}>${escape(item.service.title)}</option>`).join('')}</select></label>
    <label>Where should we come? (optional)<input name="address" maxlength="200" autocomplete="street-address" placeholder="Address, ZIP or cross street"></label>
    <label>Tell us more (optional)<textarea name="request" rows="2" maxlength="1500" placeholder="In your own words"></textarea></label>
    <button class="primary" ${preview || live ? '' : 'disabled'}>${preview ? 'Send test quote' : 'Request a quote'}</button>
    <small>${preview ? 'Use sample details. This stays in your local preview.' : live ? 'We use these details to contact you about your request.' : 'The form starts working when this site is published.'}</small>
    <small id="quote-status" role="status"></small></form>`
  const logo = image(draft.logo, '') || `<span class="monogram" aria-hidden="true">${escape(draft.name.slice(0, 1))}</span>`
  const projects = [image(project.before, `Before: ${project.title || title}`), image(project.after, `After: ${project.title || title}`)]
    .map((photo, index) => photo && `<figure>${photo}<figcaption>${index === 0 ? 'Before' : 'After'}</figcaption></figure>`).join('')
  const hub = pages.find((item) => item.id === (page.locationId || page.id) && item.servicePages)
  const cityServices = hub ? pages.filter((item) => item.locationId === hub.id) : []
  const faq = localContent.faq?.question && localContent.faq?.answer ? localContent.faq : draft.faq
  const questions = page.id === 'thanks' ? [] : [faq, ...(localContent.faqs || [])].filter((item) => item?.question && item.answer)
  const locations = pages.filter((item) => item.group === 'location')
  const menuLink = (item, label = item.label, markup = escape(label)) => link(item, markup, item.id === page.id ? 'aria-current="page"' : '')
  const nearby = pages.some((item) => item.group === 'location' && item.id !== page.id)
  const design = menuOf(template.id, draft.menu, !template.matches || template.matches.test(draft.keyword))
  const homePage = pages[0]
  const entry = (item, label = item.label) => ({ label, path: item.path, item })
  const menu = renderMenu(design, {
    home: { item: homePage },
    groups: [
      { label: design.labels.services, anchor: '/#services', links: (cityServices.length ? cityServices : services).map((item) => entry(item)) },
      { label: design.labels.areas, anchor: locations.length ? '/#areas' : '', links: locations.map((item) => entry(item)) },
      { label: 'More', links: pages.filter((item) => item.group === 'extra').map((item) => entry(item)) },
    ],
    ends: [...pages.filter((item) => item.id === 'guides'), contact].map((item) => entry(item)),
  }, ({ item, path }, text) => item ? menuLink(item, null, text) : `<a href="${path}" ${preview ? `data-page="home" data-part="${path.slice(2)}"` : ''}>${text}</a>`)
  const quoteLink = page.id === 'thanks' ? link(pages[0], 'Back to the home page') : `<a href="#quote" class="primary quote-link" ${preview ? 'data-quote-link' : ''}>${escape(draft.quoteText || 'Request a quote')}</a>`
  const photo = page.id === 'contact' || page.id === 'thanks' ? '' : (page.group ? localContent.photo : draft.photo) || templatePhoto(template, draft.keyword)
  const usePhotoBackground = template.layout === 'split' || template.layout === 'project'
  const backdrop = usePhotoBackground ? image(photo, (page.group ? localContent.photo : draft.photo) ? title : '', 'hero-background') : ''
  const media = usePhotoBackground ? '' : image(photo, title, 'hero-media')
  const callFirst = template.layout === 'response'
  const quoteBelow = callFirst || template.layout === 'canopy'
  const heroCopy = `<div class="hero-copy">${page.id === 'contact' ? edit('details', 'business details') : page.group ? edit('pageContent', 'this page') : edit('homepage', 'homepage')}
    <span class="location">${escape(place)}</span><h1>${escape(title)}</h1><p>${escape(description)}</p>
    ${page.id === 'contact' ? callLink(displayPhone) : ''}
    <div class="hero-actions">${callFirst && page.id !== 'contact' ? callLink(displayPhone, 'class="call"') : ''}${quoteLink}</div>
    <p id="call-feedback" role="status"></p></div>`
  const jobs = pageWork(draft, page)
  const workSection = jobs.length ? workBlock(jobs, { brand: draft.name, site: draft.id, home: page.id === 'home', logo: /^data:image\//.test(draft.logo || '') ? draft.logo : '', edit: edit(page.group ? 'pageContent' : 'proof', 'before and after'), className: 'section' }) : ''
  const projectSection = workSection || (page.group && project.title && (projects || project.caption) ? `<section class="section">${edit('pageContent', 'projects')}<h2>${escape(project.title)}</h2><div class="projects">${projects}</div><p>${escape(project.caption)}</p></section>` : '')
  // Only the owner's preview shows where real content is still missing. The published page leaves these out.
  const spot = (label, hint) => preview && page.group && !['extra', 'article'].includes(page.group) ? `<section class="section spot"><h2>${label}</h2><p>${hint}</p>${edit('pageContent', label.toLowerCase())}</section>` : ''
  const homeSpot = (label, hint) => preview && page.id === 'home' ? `<section class="section spot"><h2>${label}</h2><p>${hint}</p>${edit('proof', label.toLowerCase())}</section>` : ''
  const proof = draftProof(draft)
  const reviews = page.id === 'home' ? reviewBlock(proof.reviews, proof.place, { brand: draft.name, edit: edit('proof', 'reviews'), className: 'section' }) || homeSpot('Reviews', 'Empty. Add real reviews: bring them in from Google, or type them.') : ''
  const serviceCard = (item) => {
    const picture = template.layout === 'project' ? image(draft.pageContent?.[item.id]?.photo, '') : ''
    return link(item, `${picture || serviceIcon(item.label)}<h3>${escape(item.label)}</h3><p>${escape(item.service.text)}</p>`, 'class="service"')
  }
  const groups = [...new Set(services.map((item) => item.service.group || ''))]
  const trade = `${sentence(draft.keyword).replace(/\s+services?$/i, '')} services`
  const serviceSections = services.length ? `<section class="section" id="services">${edit('services', 'services')}<h2>${escape(trade)} in ${escape(page.city)}</h2>${groups.map((group) => `${groups.length > 1 ? `<p class="group-name">${escape(group || 'More services')}</p>` : ''}<div class="links">${services.filter((item) => (item.service.group || '') === group).map(serviceCard).join('')}</div>`).join('')}</section>` : ''
  // Each service page points to its neighbors in the same group first, so related pages support each other.
  const at = services.findIndex((item) => item.id === page.id)
  const related = at < 0 ? [] : [...services.slice(at + 1), ...services.slice(0, at)]
    .sort((a, b) => Number((b.service.group || '') === (page.service.group || '')) - Number((a.service.group || '') === (page.service.group || ''))).slice(0, 4)
  const relatedSection = related.length ? `<section class="section"><h2>Related services</h2><div class="links">${related.map((item) => link(item, `<h3>${escape(item.label)}</h3>`, 'class="service"')).join('')}</div></section>` : ''
  const hereSection = page.group === 'location' && !cityServices.length && services.length ? `<section class="section"><h2>${escape(trade)} in ${escape(page.city)}</h2><div class="areas">${services.map((item) => link(item, escape(item.label))).join('')}</div></section>` : ''
  // Mentions of other pages in the text become links, so related pages support each other.
  const mentioned = new Set()
  const subjects = pages.filter((item) => item.id !== page.id && item.service?.id !== (page.service?.id || ' ')).flatMap((item) =>
    item.group === 'service' && !page.locationId ? [{ page: item, words: item.label }]
      : item.group === 'city-service' && item.locationId === page.locationId ? [{ page: item, words: item.service.title }]
      : item.group === 'location' && item.city !== page.city ? [{ page: item, words: item.city }] : [])
  const linked = (text) => linkMentions(text, subjects, link, mentioned)
  const paragraphs = (text) => String(text).split(/\n\s*\n/).filter((part) => part.trim()).map((part) => `<p>${linked(part.trim())}</p>`).join('')
  const written = (localContent.sections || []).filter((item) => item.heading && item.text)
    .map((item) => `<section class="section"><h2>${escape(item.heading)}</h2>${paragraphs(item.text)}</section>`).join('')
  const brandSection = page.id === 'contact' || page.id === 'thanks' || page.locationId ? '' : factsBlock(draft.brand, { brand: draft.name, edit: edit('brand', 'brand facts') })
  const cityServiceLinks = cityServices.filter((item) => item.id !== page.id)
    .map((item) => link(item, `<h3>${escape(item.label)}</h3>`, 'class="service"')).join('')
  const cityLinks = cityServiceLinks || page.locationId ? `<section class="section"><h2>${page.locationId ? 'More' : 'Services'} in ${escape(place)}</h2><div class="links">${cityServiceLinks}${page.locationId && hub ? link(hub, `<h3>All services in ${escape(hub.city)}</h3>`, 'class="service"') : ''}</div></section>` : ''
  const about = services.find((item) => item.id === (page.extra?.serviceId || ' '))
  const aboutSection = about ? `<section class="section"><h2>Need help with this?</h2><div class="links">${serviceCard(about)}</div></section>` : ''
  // A service page lists its own guides. The home page and the other guides list a few, the guide page lists all of them.
  const reading = page.id === 'guides' ? articles : page.group === 'service' ? articles.filter((item) => item.extra.serviceId === page.id)
    : page.id === 'home' || page.group === 'article' ? articles.filter((item) => item.id !== page.id).slice(0, 6) : []
  const readingSection = reading.length ? `<section class="section"><h2>${page.id === 'guides' ? 'Questions we answer' : page.group === 'service' ? `Good to know about ${escape(page.service.title.toLowerCase())}` : 'Good to know first'}</h2><div class="links">${reading.map((item) => link(item, `<h3>${escape(item.label)}</h3>`, 'class="service"')).join('')}</div></section>` : ''
  const gallery = page.id === 'home' || page.id === 'contact' || page.group === 'extra' ? (draft.gallery || []).map((item) => { const shot = image(item.photo, item.caption || `${draft.name} at work`); return shot && `<figure>${shot}${item.caption ? `<figcaption>${escape(item.caption)}</figcaption>` : ''}</figure>` }).join('') : ''
  const gallerySection = gallery ? `<section class="section">${edit('proof', 'company photos')}<h2>${escape(draft.name)} at work</h2><div class="projects gallery">${gallery}</div></section>` : ''
  const trail = trailOf(page, pages)
  const crumbs = trail.length > 1 && page.id !== 'thanks' ? `<nav class="crumbs" aria-label="Breadcrumb">${trail.map((item) => item.id === page.id ? `<span aria-current="page">${escape(item.label)}</span>` : link(item, escape(item.id === 'home' ? 'Home' : item.label))).join(' / ')}</nav>` : ''
  const areas = [...new Set([place, ...pages.filter((item) => item.group === 'location').map((item) => `${item.city}, ${item.state}`)])]
  const row = (label, text) => text ? `<dt>${label}</dt><dd>${text}</dd>` : ''
  const touch = `<section class="section">${edit('details', 'business details')}<h2>Get in touch</h2><div class="touch">${nap('contact')}<dl>${row('Hours', escape(draft.brand?.hours?.trim() || ''))}${row('Service area', `${escape(areas.slice(0, 12).join('; '))}${areas.length > 12 ? ' and nearby' : ''}`)}</dl></div></section>`
  const quickBar = page.id === 'thanks' ? '' : `<div class="quick-bar">${callLink(`Call ${displayPhone}`)}<a href="#quote" ${preview ? 'data-quote-link' : ''}>${escape(draft.quoteText || 'Request a quote')}</a></div>`
  const subject = sentence(page.service?.title || draft.keyword)
  const parts = {
    services: page.id === 'home' ? serviceSections : '',
    written: `${page.locationId ? '' : cityLinks}${coverage ? `<section class="section"><h2>${page.group === 'article' ? 'Local notes for' : 'In and around'} ${escape(page.city)}</h2><p>${linked(coverage)}</p></section>` : ''}${written}`,
    stats: localContent.stat && localContent.statSource ? `<section class="section"><h2>${escape(page.city)} by the numbers</h2><div class="evidence"><p>${escape(localContent.stat)}</p><small>Source: ${escape(localContent.statSource)}</small></div></section>` : spot('Stats', 'Empty. Add a real number about this city or service, and where it comes from.'),
    case: localContent.caseTitle && localContent.caseText ? `<section class="section"><h2>${escape(localContent.caseTitle)}</h2><p>${escape(localContent.caseText)}</p></section>` : spot('Case study', 'Empty. Add a real job: the problem, what was done and how it ended.'),
    questions: questions.length ? `<section class="section">${faq === draft.faq ? edit('faq', 'FAQs') : edit('pageContent', 'this page')}<h2>${page.group === 'article' ? 'More questions' : `${escape(subject)} questions`}</h2>${questions.map((item) => `<details><summary><h3>${escape(item.question)}</h3></summary><p>${linked(item.answer)}</p></details>`).join('')}</section>` : '',
    project: projectSection || spot('Project', 'Empty. Add a real project with before and after photos.') || homeSpot('Before and after', 'Empty. Add a finished job with its before and after photos.'),
  }
  const order = template.order || (template.layout === 'project' ? ['project', 'services', 'written', 'stats', 'case', 'questions'] : ['services', 'written', 'stats', 'case', 'questions', 'project'])
  // A guide answers its question first.
  const body = (page.group === 'article' ? ['written', 'questions'] : order).map((key) => parts[key]).join('\n')
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(page.id === 'thanks' ? page.title : pageTitle(draft, page))}</title><meta name="description" content="${escape(shorten(localContent.description?.trim() || description, 158))}">
${preview ? '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; img-src data:; form-action \'none\'">' : ''}
${page.group === 'location' ? `<meta name="hq-city" content="${escape(place)}">` : ''}
${preview || !base || page.id === 'thanks' ? '<meta name="robots" content="noindex,nofollow">' : `<link rel="canonical" href="${escape(base + page.path)}">`}
${base && !preview && page.id !== 'thanks' ? structuredData(draft, page, pages, { base, phone, description }) : ''}
<style>${theme}${styles}${generatedSiteDesigns}${MENU_STYLE}${template.look ? tradeDesign(template.look) : ''}${body.includes('data-hq-proof') || reviews.includes('data-hq-proof') ? PROOF_STYLE : ''}</style></head><body class="${template.layout}${template.look ? ` look-${template.look}` : ''}">
<header class="site-header"><div class="wrap">${link(pages[0], `${logo}<span>${escape(draft.name)}</span>`, 'class="brand"')}${menu}${call || quoteLink}</div></header>
<main>
<section class="hero${backdrop ? ' has-photo' : ''}${quoteBelow && !media ? ' no-media' : ''}">${backdrop}<div class="wrap">${template.layout === 'starter' ? `<div>${heroCopy}${media}</div>` : heroCopy}${quoteBelow ? media : quote}</div></section>
${quoteBelow && quote ? `<div class="quote-band"><div class="wrap">${quote}</div></div>` : ''}
${template.layout === 'project' && page.id === 'home' ? `<div class="project-trust"><div class="wrap"><strong>${escape(draft.keyword)} · ${escape(place)}</strong>${locations[0] ? menuLink(locations[0], 'Service area') : ''}</div></div>` : ''}
<div class="wrap">
${crumbs}
${page.id === 'contact' ? touch : ''}
${body}
${aboutSection}${readingSection}
${brandSection}${gallerySection}
${page.id === 'home' ? reviews : ''}
${page.locationId ? cityLinks : ''}
${relatedSection}${hereSection}
${nearby ? `<section class="section" id="areas">${edit('locations', 'locations')}<h2>Nearby cities we serve</h2><div class="areas">${pages.filter((item) => item.group === 'location' && item.id !== page.id).map((item) => link(item, escape(item.label))).join('')}</div></section>` : ''}
</div></main>
<footer><div class="wrap"><div class="footer-brand">${nap('footer')}</div>
<nav aria-label="Footer">${locations[0] ? link(locations[0], escape(locations[0].label)) : ''}${link(contact, 'Contact')}${quote ? `<a href="#quote" ${preview ? 'data-quote-link' : ''}>Request a quote</a>` : ''}</nav></div></footer>
${quickBar}${preview ? previewScript(draft.id) : ''}
</body></html>`
}

// Cities still waiting for approval are left out unless the caller is building a private preview.
export function generatedSiteFiles(draft, { includeHeld = false, pages = includeHeld ? generatedPages(draft) : publishablePages(draft), forms = false } = {}) {
  const base = webAddress(draft.domain)
  const files = Object.fromEntries(pages.map((page) => [`${page.path.slice(1)}index.html`, renderGeneratedPage(draft, page, { pages, forms })]))
  if (forms) {
    const thanks = { id: 'thanks', path: '/thank-you/', label: 'Thank you', heading: 'Thank you, we got your request', title: 'Thank you', city: draft.city, state: draft.state }
    files['thank-you/index.html'] = renderGeneratedPage(draft, thanks, { pages })
  }
  if (base) {
    files['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((page) => `  <url><loc>${escape(base + page.path)}</loc></url>`).join('\n')}\n</urlset>\n`
  }
  files['robots.txt'] = base ? `User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n'
  return files
}
