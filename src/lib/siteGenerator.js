import { webAddress } from './url.js'
import { templateStyles } from './siteTemplateStyles.js'

export const templates = [
  {
    id: 'water-heater',
    name: 'Appliance Heroes · Water heaters',
    label: 'Split introduction, service list, and wide quote form',
    categories: ['Business', 'Layouts'],
    palette: 'evergreen',
    layout: 'split',
    services: [
      { title: 'Water Heater Repair', text: 'Describe the issue, the age of your unit, and whether it is leaking or has stopped heating. Ask what your visit will include.' },
      { title: 'Water Heater Replacement', text: 'Ask about compatible sizes, fuel types, and what removal and installation include before choosing a replacement.' },
    ],
    faq: { question: 'Should I repair or replace my water heater?', answer: 'Ask for an assessment of the issue, the age of the unit, and the cost of repair compared with replacement.' },
  },
  { id: 'project', name: 'Project Showcase', label: 'Wide project photography for cabinets, concrete, and drywall', categories: ['Business', 'Layouts'], palette: 'brick', layout: 'project' },
  { id: 'response', name: 'Quick Response', label: 'Prominent phone controls for roadside and call-first services', categories: ['Business', 'Landing'], palette: 'midnight', layout: 'response' },
  { id: 'blank', name: 'Start from scratch', label: 'Add your own service content', categories: ['Custom'], palette: 'slate', layout: 'starter' },
]

export const palettes = {
  evergreen: { name: 'Evergreen', ink: '#132c31', header: '#132f33', hero: '#123439', tint: '#24524c', light: '#f9faf6', accent: '#f1ba63' },
  brick: { name: 'Clay & cream', ink: '#37251e', header: '#38251d', hero: '#f0d8c6', tint: '#faf0e4', light: '#fcf6ec', accent: '#a3442c' },
  midnight: { name: 'Midnight & amber', ink: '#18263f', header: '#121c30', hero: '#15243d', tint: '#26395a', light: '#f6f8fc', accent: '#f9c450' },
  slate: { name: 'Slate & blue', ink: '#1d2e45', header: '#203047', hero: '#243751', tint: '#375771', light: '#f5f8fc', accent: '#c1ddfb' },
}

export const slugify = (value) => String(value ?? '').normalize('NFKD').replace(/[\u0300-\u036f]/g, '')
  .toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-+|-+$/g, '')

const escape = (value) => String(value ?? '').replace(/[&<>"']/g, (char) => (
  { '&': '&amp;', '<': '&lt;', '>': '&gt;', '"': '&quot;', "'": '&#39;' }[char]
))
const digits = (value) => String(value ?? '').replace(/\D/g, '')

export function newDraft(brief, templateId, id) {
  const template = templates.find((item) => item.id === templateId) ?? templates.at(-1)
  const place = `${brief.city}, ${brief.state}`
  const useWaterHeaterCopy = template.id === 'water-heater' && /\bwater[\s-]+heaters?\b/i.test(brief.keyword)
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
    headline: useWaterHeaterCopy ? `Water heater help in ${place}` : `${brief.keyword} in ${place}`,
    intro: useWaterHeaterCopy
      ? 'No hot water or a unit that keeps breaking down? Tell us what happened so we can help you find the next step.'
      : `Tell us what you need and where you are in ${place}.`,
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
    services: (useWaterHeaterCopy ? template.services : [{ title: brief.keyword, text: '' }]).map((service, index) => ({ ...service, id: `service-${index + 1}` })),
    faq: useWaterHeaterCopy ? template.faq : { question: '', answer: '' },
    testimonial: { quote: '', credit: '' },
    project: { title: '', caption: '', before: '', after: '' },
    photo: '',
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
  return [
    { id: 'home', label: 'Homepage', path: '/', ...mainLocation },
    ...locations.map((location) => ({ ...location, label: `${location.city}, ${location.state}`, group: 'location' })),
    ...draft.services.map((service) => {
      const base = slugify(service.title) || 'service'
      let slug = base
      for (let suffix = 2; used.has(slug); suffix++) slug = `${base}-${suffix}`
      used.add(slug)
      return { id: service.id, label: service.title, path: `/${city}/${slug}/`, service, group: 'service', ...mainLocation }
    }),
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

export function renderGeneratedPage(draft, page, { preview = false, editControls = preview, pages = generatedPages(draft) } = {}) {
  const template = templates.find((item) => item.id === draft.templateId) ?? templates.at(-1)
  const palette = Object.hasOwn(palettes, draft.palette) ? draft.palette : template.palette
  const colors = palettes[palette]
  const theme = `:root{--ink:${colors.ink};--header:${colors.header};--hero:${colors.hero};--tint:${colors.tint};--light:${colors.light};--accent:${colors.accent};--on-accent:${palette === 'brick' ? '#fff' : '#192e30'};--on-hero:${palette === 'brick' ? colors.ink : '#fff'}}`
  const contact = pages.find((item) => item.id === 'contact')
  const place = `${page.city}, ${page.state}`
  const localContent = draft.pageContent?.[page.id] || {}
  const pageHeading = page.service?.title || draft.keyword
  const title = page.id === 'contact' ? `Contact ${draft.name}`
    : page.group ? localContent.headline || `${pageHeading} in ${place}` : draft.headline
  const description = page.id === 'contact' ? `Call or ask for a quote for service in ${place}.`
    : page.group ? localContent.intro || page.service?.text || (page.id === 'city' ? draft.intro : '') : draft.intro
  const coverage = page.group ? localContent.coverage || (page.id === 'city' ? draft.coverage : '') : draft.coverage
  const project = page.group ? localContent.project || {} : draft.project
  const displayPhone = pagePhone(draft, page.id)
  const phone = digits(displayPhone)
  const callable = /^1?\d{10}$/.test(phone)
  const publicAddress = draft.showAddress && draft.businessAddress?.trim() ? `<address>${escape(draft.businessAddress)}</address>` : ''
  const base = webAddress(draft.domain)
  const edit = (key, label) => editControls ? `<button type="button" class="edit" data-edit="${key}">Edit ${label}</button>` : ''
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
  const locationPages = pages.filter((item) => item.group === 'location')
  const servicePages = pages.filter((item) => item.group === 'service')
  const menuItem = (target, label = target.label) => link(target, escape(label), target.id === page.id ? 'aria-current="page"' : '')
  const menuGroup = (label, targets) => targets.length ? `<details class="menu-group"><summary>${label}</summary><div class="menu-list">${targets.map((target) => menuItem(target)).join('')}</div></details>` : ''
  const menu = `<nav class="menu" aria-label="Main menu">${menuItem(pages[0], 'Home')}${menuGroup('Services', servicePages)}${menuGroup('Service areas', locationPages)}${menuItem(contact)}</nav>`
  const quoteLink = `<a class="quote-link" href="#quote" ${preview ? 'data-quote-link' : ''}>${escape(draft.quoteText || 'Request a quote')}</a>`
  const heroPhoto = page.id === 'contact' ? '' : image(page.group ? localContent.photo : draft.photo, `${draft.name} service photo`, 'hero-photo')
  const heroMedia = heroPhoto ? `<figure class="hero-media">${heroPhoto}</figure>` : ''
  const heroCopy = `<div class="hero-copy">${page.id === 'contact' ? edit('details', 'business details') : page.group ? edit('pageContent', 'this page') : edit('homepage', 'homepage')}
    <span class="location">${escape(place)}</span><h1>${escape(title)}</h1><p class="hero-intro">${escape(description)}</p>
    <div class="hero-actions">${template.layout === 'response' ? callLink(displayPhone, 'class="call"') : ''}${quoteLink}</div>
    ${page.id === 'contact' ? (template.layout === 'response' ? '' : `<p>${callLink(displayPhone)}</p>`) + publicAddress : ''}<p id="call-feedback" role="status"></p></div>`
  const services = `<section class="section">${edit('services', 'services')}<h2>Services</h2><div class="links">${servicePages
    .map((item) => link(item, `<h3>${escape(item.label)}</h3><p>${escape(item.service.text)}</p>`, 'class="service"')).join('')}</div></section>`
  const projectSection = project.title && (projects || project.caption) ? `<section class="section">${edit(page.group ? 'pageContent' : 'proof', 'projects')}<h2>${escape(project.title)}</h2><div class="projects">${projects}</div><p>${escape(project.caption)}</p></section>` : ''
  const projectHero = `<section class="project-hero"><div class="wrap">${heroCopy}${heroMedia}</div></section><section class="project-intake"><div class="wrap">${quote}</div></section>`
  const splitHero = `<section class="split-hero"><div class="wrap">${heroCopy}<div class="split-side">${heroMedia}${services}</div></div></section><section class="split-intake"><div class="wrap">${quote}</div></section>`
  const responseHero = `<section class="response-hero"><div class="wrap">${heroCopy}${quote}</div>${heroMedia ? `<div class="wrap">${heroMedia}</div>` : ''}</section>`
  const starterHero = `<section class="starter-hero"><div class="wrap"><div>${heroCopy}${heroMedia}</div>${quote}</div></section>`
  const hero = { project: projectHero, split: splitHero, response: responseHero, starter: starterHero }[template.layout]
  return `<!doctype html>
<html lang="en"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${escape(title)} | ${escape(draft.name)}</title><meta name="description" content="${escape(description)}">
${preview ? '<meta http-equiv="Content-Security-Policy" content="default-src \'none\'; style-src \'unsafe-inline\'; script-src \'unsafe-inline\'; img-src data:; form-action \'none\'">' : ''}
${preview || !base ? '<meta name="robots" content="noindex,nofollow">' : `<link rel="canonical" href="${escape(base + page.path)}">`}
<style>${theme}${templateStyles}</style></head><body class="${template.layout}">
<header><div class="wrap brand-row">${link(pages[0], `${logo}<span>${escape(draft.name)}</span>`, 'class="brand"')}${call}${menu}</div></header>
<main>${hero}<div class="wrap">
${template.layout === 'project' ? projectSection : ''}${template.layout === 'split' ? '' : services}
${coverage ? `<section class="section"><h2>Local service coverage</h2><p>${escape(coverage)}</p></section>` : ''}
${localContent.stat && localContent.statSource ? `<section class="section"><h2>Local information</h2><div class="evidence"><p>${escape(localContent.stat)}</p><small>Source: ${escape(localContent.statSource)}</small></div></section>` : ''}
${localContent.caseTitle && localContent.caseText ? `<section class="section"><h2>${escape(localContent.caseTitle)}</h2><p>${escape(localContent.caseText)}</p></section>` : ''}
${draft.faq.question && draft.faq.answer ? `<section class="section">${edit('faq', 'FAQs')}<h2>Frequently asked questions</h2><details class="faq"><summary>${escape(draft.faq.question)}</summary><p>${escape(draft.faq.answer)}</p></details></section>` : ''}
${draft.testimonial.quote && draft.testimonial.credit ? `<section class="section">${edit('proof', 'testimonials')}<h2>What customers say</h2><div class="evidence"><blockquote>${escape(draft.testimonial.quote)}</blockquote><small>${escape(draft.testimonial.credit)}</small></div></section>` : ''}
${template.layout === 'project' ? '' : projectSection}
${locationPages.some((item) => item.id !== page.id) ? `<section class="section">${edit('locations', 'locations')}<h2>Service areas</h2><div class="areas">${locationPages.filter((item) => item.id !== page.id).map((item) => link(item, escape(item.label))).join('')}</div></section>` : ''}
</div></main>
<footer><div class="wrap footer-row"><div><strong>${escape(draft.name)}</strong>${publicAddress}</div>
<nav aria-label="Footer">${link(pages[1], escape(place))}${link(contact, 'Contact')}${callLink(displayPhone)}<a href="#quote" ${preview ? 'data-quote-link' : ''}>Request a quote</a></nav></div></footer>
${preview ? previewScript(draft.id) : ''}
</body></html>`
}

export function generatedSiteFiles(draft) {
  const pages = generatedPages(draft)
  const base = webAddress(draft.domain)
  const files = Object.fromEntries(pages.map((page) => [`${page.path.slice(1)}index.html`, renderGeneratedPage(draft, page, { pages })]))
  if (base) {
    files['sitemap.xml'] = `<?xml version="1.0" encoding="UTF-8"?>\n<urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9">\n${pages.map((page) => `  <url><loc>${escape(base + page.path)}</loc></url>`).join('\n')}\n</urlset>\n`
  }
  files['robots.txt'] = base ? `User-agent: *\nAllow: /\nSitemap: ${base}/sitemap.xml\n` : 'User-agent: *\nDisallow: /\n'
  return files
}
