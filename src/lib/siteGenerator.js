import { webAddress } from './url.js'
import { publishablePages } from './cityPages.js'
import { generatedSiteDesigns } from './generatedSiteDesigns.js'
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
  { id: 'project', name: 'Project Showcase', label: 'Concrete, drywall and project-based trades', categories: ['Business', 'Layouts'], palette: 'brick', layout: 'project' },
  { id: 'response', name: 'Quick Response', label: 'Roadside and other call-first services', categories: ['Business', 'Landing'], palette: 'midnight', layout: 'response' },
  { id: 'blank', name: 'Start from scratch', label: 'Add your own service content', categories: ['Custom'], palette: 'slate', layout: 'starter' },
]

export const palettes = {
  evergreen: { name: 'Evergreen', ink: '#132c31', header: '#132f33', hero: '#123439', tint: '#24524c', light: '#f9faf6', accent: '#f1ba63' },
  brick: { name: 'Clay & cream', ink: '#37251e', header: '#38251d', hero: '#f0d8c6', tint: '#faf0e4', light: '#fcf6ec', accent: '#a3442c' },
  midnight: { name: 'Midnight & amber', ink: '#18263f', header: '#121c30', hero: '#15243d', tint: '#26395a', light: '#f6f8fc', accent: '#f9c450' },
  slate: { name: 'Slate & blue', ink: '#1d2e45', header: '#203047', hero: '#243751', tint: '#375771', light: '#f5f8fc', accent: '#c1ddfb' },
  canopy: { name: 'Olive & linen', ink: '#202b1b', header: '#26331f', hero: '#eae4d5', tint: '#eee9df', light: '#f9f6ed', accent: '#d4ad68' },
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
const digits = (value) => String(value ?? '').replace(/\D/g, '')

export function newDraft(brief, templateId, id) {
  const template = resolveTemplate(templateId, brief.keyword)
  const place = `${brief.city}, ${brief.state}`
  const niche = template.matches?.test(brief.keyword) ? template : null
  const services = niche?.services || [{ title: brief.keyword, text: '' }]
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
    headline: niche ? niche.headline(place, brief.keyword) : `${brief.keyword} in ${place}`,
    intro: niche?.intro || `Tell us what you need and where you are in ${place}.`,
    coverage: '',
    callText: 'Call for help',
    quoteText: 'Request a quote',
    palette: template.palette,
    businessAddress: '',
    showAddress: false,
    pagePhones: {},
    logo: '',
    locations: [],
    pageContent: {},
    services: services.map((service, index) => ({ ...service, id: `service-${index + 1}` })),
    faq: niche?.faq || { question: '', answer: '' },
    testimonial: { quote: '', credit: '', source: '' },
    project: { title: '', caption: '', before: '', after: '' },
    photo: '',
  }
}

export function cloneDraft(source, brief, id) {
  const draft = newDraft({ ...brief, nicheId: source.nicheId, keyword: source.keyword, domain: '', phone: '' }, source.templateId, id)
  return {
    ...draft,
    clonedFrom: source.id,
    palette: source.palette,
    headline: draft.templateId === 'cabinet' ? `Cabinet design and installation in ${brief.city}` : draft.headline,
    services: source.services.map(({ title }, index) => ({ id: `service-${index + 1}`, title, text: '' })),
    faq: { question: '', answer: '' },
  }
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
  return [
    { id: 'home', label: 'Homepage', path: '/', ...mainLocation },
    ...locations.map((location) => ({ ...location, label: `${location.city}, ${location.state}`, group: 'location' })),
    ...services.map(({ service, slug }) => ({ id: service.id, label: service.title, path: `/${city}/${slug}/`, service, group: 'service', ...mainLocation })),
    ...locations.filter((location) => location.servicePages).flatMap((location) => services.map(({ service, slug }) => ({
      id: `${location.id}:${service.id}`, locationId: location.id, label: `${service.title} in ${location.city}`,
      path: `${location.path}${slug}/`, service, group: 'city-service',
      city: location.city, state: location.state, territoryId: location.territoryId,
    }))),
    { id: 'contact', label: 'Contact', path: '/contact/', ...mainLocation },
  ]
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
form{padding:17px;background:#fff;border-radius:12px;color:var(--ink);display:grid;gap:9px}form h2{font-size:25px}form label{display:grid;gap:3px;font-size:12px;font-weight:650}input,textarea{font:inherit;min-width:0;border:1px solid #c8d6d1;border-radius:6px;padding:7px 9px;background:#fff}textarea{resize:vertical}form small{color:#516661}form [role=status]:empty{display:none}
.section{padding:35px 0}.section h2{font-size:31px;margin-bottom:16px}.section p{max-width:65ch}.links,.projects{display:grid;grid-template-columns:repeat(2,minmax(0,1fr));gap:12px}.service,details,.evidence{display:block;padding:15px;border:1px solid #d9e3db;border-radius:9px;background:#fff}.service{text-decoration:none}.service h3{font-size:15px}.service p{font-size:13px;margin-top:6px;color:#4f635f}.service:hover{border-color:#34816d}summary{cursor:pointer}details p{margin-top:7px}.projects figure{margin:0}.projects img{width:100%;height:150px;object-fit:cover;border-radius:5px}blockquote{margin:0 0 8px}
.areas{display:flex;flex-wrap:wrap;gap:8px}.areas a{padding:7px 11px;border:1px solid #d9e3db;border-radius:7px;background:#fff}
footer{padding:23px 0;font-size:13px}footer .wrap{display:flex;justify-content:space-between;gap:16px;flex-wrap:wrap}footer nav{display:flex;flex-wrap:wrap;gap:16px}
address{font-style:normal;white-space:pre-line;margin:6px 0}
.edit{background:#fff5d8;border:0;border-radius:5px;padding:4px 8px;color:#342302;cursor:pointer;font:600 11px system-ui;margin:0 0 7px}
.project .monogram{border-radius:0}
.response h1,.response h2,.response .monogram{font-family:system-ui,sans-serif;font-weight:850;letter-spacing:-.035em}.response header{position:sticky;top:0;z-index:2}
@media(max-width:590px){.wrap{padding:0 17px}header .wrap{min-height:62px;gap:9px}.call{padding:8px 9px}.hero{padding:24px 0 29px}.hero .wrap,.links{grid-template-columns:1fr;gap:16px}.hero h1{font-size:36px}.section{padding:24px 0}}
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
  if (control.dataset.edit) send('edit', control.dataset.edit);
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

export function renderGeneratedPage(draft, page, { preview = false, pages = generatedPages(draft) } = {}) {
  const template = resolveTemplate(draft.templateId, draft.keyword)
  const palette = Object.hasOwn(palettes, draft.palette) ? draft.palette : template.palette
  const colors = palettes[palette]
  const theme = `:root{--ink:${colors.ink};--header:${colors.header};--hero:${colors.hero};--tint:${colors.tint};--light:${colors.light};--accent:${colors.accent};--on-accent:${palette === 'brick' ? '#fff' : '#192e30'};--on-hero:${palette === 'brick' ? colors.ink : '#fff'}}`
  const contact = pages.find((item) => item.id === 'contact')
  const place = `${page.city}, ${page.state}`
  const localContent = draft.pageContent?.[page.id] || {}
  const pageHeading = page.service?.title || draft.keyword
  const title = page.id === 'contact' ? `Contact ${draft.name}`
    : page.group ? localContent.headline || `${pageHeading} in ${place}` : draft.headline
  const localizedTitle = template.id === 'cabinet' && page.id === 'home' && !title.toLowerCase().includes(page.city.toLowerCase())
    ? `${title} in ${place}` : title
  const description = page.id === 'contact' ? `Call or ask for a quote for service in ${place}.`
    : page.group ? localContent.intro || page.service?.text || (page.id === 'city' ? draft.intro : '') : draft.intro
  const coverage = page.group ? localContent.coverage || (page.id === 'city' ? draft.coverage : '') : draft.coverage
  const project = page.group ? localContent.project || {} : draft.project
  const displayPhone = pagePhone(draft, page.id)
  const phone = digits(displayPhone)
  const callable = /^1?\d{10}$/.test(phone)
  const publicAddress = draft.showAddress && draft.businessAddress?.trim() ? `<address>${escape(draft.businessAddress)}</address>` : ''
  const base = webAddress(draft.domain)
  const edit = (key, label) => preview ? `<button type="button" class="edit" data-edit="${key}">Edit ${label}</button>` : ''
  const link = (target, text, extra = '') => `<a href="${target.path}" ${preview ? `data-page="${escape(target.id)}"` : ''} ${extra}>${text}</a>`
  const callLink = (text, style = '') => callable ? `<a ${style} href="tel:+${phone.length === 10 ? '1' : ''}${phone}" ${preview ? 'data-call' : ''}>${escape(text)}</a>` : ''
  const call = callLink(draft.callText || 'Call for help', 'class="call"')
  const quote = `<form id="quote"><h2>${escape(draft.quoteText || 'Request a quote')}</h2>
    <label>Name<input name="name" required autocomplete="name"></label>
    <label>Phone<input name="phone" type="tel" required autocomplete="tel"></label>
    <label>What do you need?<textarea name="request" rows="2" required></textarea></label>
    <button class="primary" ${preview ? '' : 'disabled'}>${preview ? 'Send test quote' : 'Request a quote'}</button>
    <small>${preview ? 'Use sample details. This stays in your local preview.' : 'Quote intake will be connected before launch.'}</small>
    <small id="quote-status" role="status"></small></form>`
  const logo = image(draft.logo, '') || `<span class="monogram" aria-hidden="true">${escape(draft.name.slice(0, 1))}</span>`
  const projects = [image(project.before, 'Before the project'), image(project.after, 'After the project')]
    .map((photo, index) => photo && `<figure>${photo}<figcaption>${index === 0 ? 'Before' : 'After'}</figcaption></figure>`).join('')
  const services = pages.filter((item) => item.group === 'service')
  const hub = pages.find((item) => item.id === (page.locationId || page.id) && item.servicePages)
  const cityServices = hub ? pages.filter((item) => item.locationId === hub.id) : []
  const faq = localContent.faq?.question && localContent.faq?.answer ? localContent.faq : draft.faq
  const locations = pages.filter((item) => item.group === 'location')
  const menuLink = (item, label = item.label) => link(item, escape(label), item.id === page.id ? 'aria-current="page"' : '')
  const menuGroup = (label, group) => group.length ? `<details><summary>${label}</summary><div class="menu-links">${group.map((item) => menuLink(item)).join('')}</div></details>` : ''
  const menu = `<nav class="site-menu" aria-label="Main menu">${menuLink(pages[0], 'Home')}${menuGroup('Services', cityServices.length ? cityServices : services)}${menuGroup('Locations', locations)}${menuLink(contact)}</nav>`
  const quoteLink = `<a href="#quote" class="primary quote-link" ${preview ? 'data-quote-link' : ''}>${escape(draft.quoteText || 'Request a quote')}</a>`
  const photo = page.id === 'contact' ? '' : (page.group ? localContent.photo : draft.photo) || templatePhoto(template, draft.keyword)
  const usePhotoBackground = template.layout === 'split' || template.layout === 'project'
  const backdrop = usePhotoBackground ? image(photo, '', 'hero-background') : ''
  const media = usePhotoBackground ? '' : image(photo, `${draft.name} service photo`, 'hero-media')
  const callFirst = template.layout === 'response'
  const quoteBelow = callFirst || template.layout === 'canopy'
  const heroCopy = `<div class="hero-copy">${page.id === 'contact' ? edit('details', 'business details') : page.group ? edit('pageContent', 'this page') : edit('homepage', 'homepage')}
    <span class="location">${escape(place)}</span><h1>${escape(title)}</h1><p>${escape(description)}</p>
    ${page.id === 'contact' ? callLink(displayPhone) + publicAddress : ''}
    <div class="hero-actions">${callFirst && page.id !== 'contact' ? callLink(displayPhone, 'class="call"') : ''}${quoteLink}</div>
    <p id="call-feedback" role="status"></p></div>`
  const projectSection = project.title && (projects || project.caption) ? `<section class="section">${edit(page.group ? 'pageContent' : 'proof', 'projects')}<h2>${escape(project.title)}</h2><div class="projects">${projects}</div><p>${escape(project.caption)}</p></section>` : ''
  const review = draft.testimonial || {}
  const address = webAddress(review.source)
  const reviewUrl = address && /^(?:g\.page|maps\.app\.goo\.gl|(?:www\.|maps\.|search\.)?google\.com)$/i.test(new URL(address).hostname) ? address : ''
  const reviewLink = reviewUrl ? `<a href="${escape(reviewUrl)}" rel="noopener noreferrer">Read reviews on Google</a>` : ''
  const reviewQuote = review.quote && review.credit ? `<figure class="review-quote"><blockquote>${escape(review.quote)}</blockquote><figcaption>${escape(review.credit)}</figcaption></figure>` : ''
  const reviews = reviewQuote || reviewLink ? `<section class="section reviews" aria-labelledby="reviews-title">${edit('proof', 'reviews')}<h2 id="reviews-title">Customer reviews</h2>${reviewQuote}${reviewLink}</section>` : ''
  const serviceLinks = services.map((item) => {
    const picture = template.layout === 'project' ? image(draft.pageContent?.[item.id]?.photo, '') : ''
    return link(item, `${picture}<h3>${escape(item.label)}</h3><p>${escape(item.service.text)}</p>`, 'class="service"')
  }).join('')
  const cityServiceLinks = cityServices.filter((item) => item.id !== page.id)
    .map((item) => link(item, `<h3>${escape(item.label)}</h3>`, 'class="service"')).join('')
  const cityLinks = cityServiceLinks || page.locationId ? `<section class="section"><h2>${page.locationId ? 'More' : 'Services'} in ${escape(place)}</h2><div class="links">${cityServiceLinks}${page.locationId && hub ? link(hub, `<h3>All services in ${escape(hub.city)}</h3>`, 'class="service"') : ''}</div></section>` : ''
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(localizedTitle)} | ${escape(draft.name)}</title><meta name="description" content="${escape(description)}">
${preview ? '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; img-src data:; form-action \'none\'">' : ''}
${preview || !base ? '<meta name="robots" content="noindex,nofollow">' : `<link rel="canonical" href="${escape(base + page.path)}">`}
<style>${theme}${styles}${generatedSiteDesigns}</style></head><body class="${template.layout}">
<header class="site-header"><div class="wrap">${link(pages[0], `${logo}<span>${escape(draft.name)}</span>`, 'class="brand"')}${menu}${call || quoteLink}</div></header>
<main>
<section class="hero${backdrop ? ' has-photo' : ''}${quoteBelow && !media ? ' no-media' : ''}">${backdrop}<div class="wrap">${template.layout === 'starter' ? `<div>${heroCopy}${media}</div>` : heroCopy}${quoteBelow ? media : quote}</div></section>
${quoteBelow ? `<div class="quote-band"><div class="wrap">${quote}</div></div>` : ''}
${template.layout === 'project' && page.id === 'home' ? `<div class="project-trust"><div class="wrap"><strong>${escape(draft.keyword)} · ${escape(place)}</strong>${menuLink(pages[1], 'Service area')}</div></div>` : ''}
<div class="wrap">
${template.layout === 'project' ? projectSection : ''}
${page.id === 'home' && serviceLinks ? `<section class="section">${edit('services', 'services')}<h2>Services</h2><div class="links">${serviceLinks}</div></section>` : ''}
${page.locationId ? '' : cityLinks}
${coverage ? `<section class="section"><h2>Local service coverage</h2><p>${escape(coverage)}</p></section>` : ''}
${localContent.stat && localContent.statSource ? `<section class="section"><h2>Local information</h2><div class="evidence"><p>${escape(localContent.stat)}</p><small>Source: ${escape(localContent.statSource)}</small></div></section>` : ''}
${localContent.caseTitle && localContent.caseText ? `<section class="section"><h2>${escape(localContent.caseTitle)}</h2><p>${escape(localContent.caseText)}</p></section>` : ''}
${faq.question && faq.answer ? `<section class="section">${faq === draft.faq ? edit('faq', 'FAQs') : edit('pageContent', 'this page')}<h2>Frequently asked questions</h2><details><summary>${escape(faq.question)}</summary><p>${escape(faq.answer)}</p></details></section>` : ''}
${page.id === 'home' ? reviews : ''}
${template.layout === 'project' ? '' : projectSection}
${page.locationId ? cityLinks : ''}
${pages.some((item) => item.group === 'location' && item.id !== page.id) ? `<section class="section">${edit('locations', 'locations')}<h2>Service areas</h2><div class="areas">${pages.filter((item) => item.group === 'location' && item.id !== page.id).map((item) => link(item, escape(item.label))).join('')}</div></section>` : ''}
</div></main>
<footer><div class="wrap"><div class="footer-brand"><strong>${escape(draft.name)}</strong>${publicAddress}</div>
<nav aria-label="Footer">${link(pages[1], escape(place))}${link(contact, 'Contact')}${callLink(displayPhone)}<a href="#quote" ${preview ? 'data-quote-link' : ''}>Request a quote</a></nav></div></footer>
${preview ? previewScript(draft.id) : ''}
</body></html>`
}

// Cities still waiting for approval are left out unless the caller is building a private preview.
export function generatedSiteFiles(draft, { includeHeld = false } = {}) {
  const pages = includeHeld ? generatedPages(draft) : publishablePages(draft)
  const base = webAddress(draft.domain)
  const files = Object.fromEntries(pages.map((page) => [`${page.path.slice(1)}index.html`, renderGeneratedPage(draft, page, { pages })]))
  if (base) {
    files['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((page) => `  <url><loc>${escape(base + page.path)}</loc></url>`).join('\n')}\n</urlset>\n`
  }
  files['robots.txt'] = base ? `User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n'
  return files
}
