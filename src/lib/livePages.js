// New pages for a website that is already live. They get the live site's own header, footer and styles,
// and are saved as finished HTML files, so they work the same on every kind of website.
import { generatedPages, pageTitle, slugify } from './siteGenerator.js'

const clean = (value, max = 4000) => String(value ?? '').trim().slice(0, max)
const safe = (text) => clean(text).replace(/[&<>"'`{}$\\]/g, (letter) => `&#${letter.charCodeAt(0)};`)
const GROUPS = ['service', 'location', 'extra', 'article']
export const MAX_NEW = 20

// What the builder's tools need to know about a live website. Its own service pages count as services, so new pages can point to them.
export const blankPlan = (siteId, known) => ({
  id: siteId, templateId: '', name: '', city: '', state: '', keyword: '', domain: '', phone: '', headline: '', intro: '', coverage: '', faq: { question: '', answer: '' },
  services: [], extraPages: [], locations: [], pageContent: {}, pagePhones: {}, brand: {}, launch: { areas: '', notes: '', facts: [] }, ...known,
})
export const planView = (plan, { name, services }) => ({ ...plan, name, headline: name || plan.keyword || 'Home', services: [...services.map(({ path, title }) => ({ id: `live${path}`, title, text: '', live: path })), ...plan.services] })
export const withoutLive = (view) => ({ ...view, services: view.services.filter((item) => !item.live) })

// The pages that are new. An address the website already has gets a number.
export function newPages(view, taken = []) {
  const used = new Set(taken.map((path) => path.replace(/index\.html?$|\.html?$|\/$/gi, '').toLowerCase()))
  return generatedPages(view).filter((page) => GROUPS.includes(page.group) && page.id !== 'city' && !page.service?.live).map((page) => {
    const base = page.path.replace(/\/$/, '')
    let path = base
    for (let next = 2; used.has(path); next++) path = `${base}-${next}`
    used.add(path)
    return { ...page, path: `${path}/` }
  })
}
const isWritten = (view, page) => Boolean(clean(view.pageContent?.[page.id]?.intro))
const placeOf = (view, page) => page.group === 'location' ? view.locations.find((item) => item.id === page.id) : view.launch

// Written pages go live once every fact the writer used for them is checked.
export function planState(view, pages) {
  const openFacts = (page) => (placeOf(view, page)?.facts || []).filter((fact) => !fact.ok).length
  const written = pages.filter((page) => isWritten(view, page))
  return { empty: pages.filter((page) => !isWritten(view, page)), waiting: written.filter(openFacts), ready: written.filter((page) => !openFacts(page)) }
}

// Everything one page needs, without the rest of the plan.
export function pageData(view, page, goingLive = []) {
  const own = view.pageContent?.[page.id] || {}
  const about = page.extra?.serviceId && view.services.find((item) => item.id === page.extra.serviceId)
  // Only a page that is live, or goes live in the same publish, can be linked.
  const target = about && (about.live || goingLive.find((item) => item.id === about.id)?.path)
  return {
    path: page.path, kind: page.group, label: clean(page.label, 120), heading: clean(page.heading, 240), title: clean(pageTitle(view, page), 160), description: clean(own.description || own.intro, 300),
    place: page.group === 'extra' || page.group === 'article' ? '' : `${page.city}, ${page.state}`, city: clean(page.city, 80),
    intro: clean(own.intro, 1200), coverage: clean(own.coverage, 1000), sections: (own.sections || []).filter((item) => clean(item.heading) && clean(item.text)).map((item) => ({ heading: item.heading, text: item.text })),
    faqs: [own.faq, ...(own.faqs || [])].filter((item) => clean(item?.question) && clean(item?.answer)).map((item) => ({ question: item.question, answer: item.answer })),
    stat: clean(own.stat, 500), statSource: clean(own.statSource, 500), caseTitle: clean(own.caseTitle, 240), caseText: clean(own.caseText, 1800),
    // The other services, so visitors and Google can get from page to page.
    links: [...view.services.filter((item) => item.live).map((item) => ({ label: item.title, path: item.live })), ...goingLive.filter((item) => item.group === 'service').map((item) => ({ label: item.label, path: item.path }))].filter((item) => item.path !== page.path && item.path !== target).slice(0, 8),
    about: target ? { label: about.title, path: target } : null,
  }
}

const goodLink = (link) => /^\/(?!\/)[\w./%-]{1,300}$/.test(link?.path || '') && clean(link.label)
// What the browser sent, checked before it becomes a page.
export function readPages(list) {
  const bad = () => { throw new Error('HQ could not read the new pages. Reload the editor.') }
  if (!Array.isArray(list) || list.length > MAX_NEW) bad()
  const pair = (items, a, b, max) => Array.isArray(items) ? items.slice(0, max).map((item) => ({ [a]: clean(item?.[a], 240), [b]: clean(item?.[b], 2000) })).filter((item) => item[a] && item[b]) : []
  const seen = new Set()
  return list.map((item) => {
    if (!/^\/(?:[a-z\d][a-z\d-]{0,90}\/){1,3}$/.test(item?.path || '') || !GROUPS.includes(item.kind) || !clean(item.heading) || !clean(item.intro) || seen.has(item.path)) bad()
    seen.add(item.path)
    return {
      path: item.path, kind: item.kind, label: clean(item.label, 120) || clean(item.heading, 120), heading: clean(item.heading, 240), title: clean(item.title, 160) || clean(item.heading, 160), description: clean(item.description, 300),
      place: clean(item.place, 100), city: clean(item.city, 80), intro: clean(item.intro, 1200), coverage: clean(item.coverage, 1000), sections: pair(item.sections, 'heading', 'text', 8), faqs: pair(item.faqs, 'question', 'answer', 7),
      stat: clean(item.stat, 500), statSource: clean(item.statSource, 500), caseTitle: clean(item.caseTitle, 240), caseText: clean(item.caseText, 1800),
      links: (Array.isArray(item.links) ? item.links.slice(0, 8) : []).filter(goodLink).map((link) => ({ label: clean(link.label, 120), path: link.path })),
      about: goodLink(item.about) ? { label: clean(item.about.label, 120), path: item.about.path } : null,
    }
  })
}

const STYLE = [
  '.hq-page{display:block;max-width:820px;margin:0 auto;padding:48px 20px 64px;box-sizing:border-box;text-align:left;line-height:1.65}.hq-page *{box-sizing:border-box}.hq-page.under{padding-top:150px}',
  '.hq-page h1,.hq-page h2{font-weight:800}.hq-page h1{margin:0 0 16px;font-size:clamp(28px,5vw,44px);line-height:1.12}.hq-page h2{margin:38px 0 10px;font-size:clamp(21px,3vw,28px);line-height:1.2}.hq-page p{margin:0 0 14px}.hq-page a{color:inherit;text-decoration:underline}',
  '.hq-crumbs{margin:0 0 18px;font-size:13px;opacity:.8}.hq-actions{display:flex;flex-wrap:wrap;gap:12px;margin:22px 0}.hq-page .hq-actions a{display:inline-block;padding:13px 20px;border:2px solid currentColor;border-radius:8px;font-weight:700;text-decoration:none}',
  '.hq-page details{padding:12px 0;border-bottom:1px solid #8885}.hq-page summary{cursor:pointer;font-weight:700}.hq-page details p{margin:10px 0 0}.hq-stat{margin:0;padding:16px 18px;border-left:4px solid currentColor;background:#8881}.hq-stat small{display:block;margin-top:6px}',
].join('')

// `shell` comes from the live home page: what goes around the words.
export function livePage(shell, page) {
  const words = (text) => String(text).split(/\n\s*\n/).filter((part) => part.trim()).map((part) => `<p>${safe(part)}</p>`).join('\n')
  const actions = `<div class="hq-actions">${shell.phone ? `<a href="tel:${safe(shell.phone.link)}">Call ${safe(shell.phone.text)}</a>` : ''}${shell.quote ? `<a href="${safe(shell.quote.href)}">${safe(shell.quote.text)}</a>` : ''}</div>`
  const main = `<main class="hq-page${shell.under ? ' under' : ''}">
<nav class="hq-crumbs" aria-label="Breadcrumb"><a href="/">Home</a> / <span aria-current="page">${safe(page.label)}</span></nav>
<h1>${safe(page.heading)}</h1>
${words(page.intro)}
${actions}
${page.coverage ? `<section><h2>In and around ${safe(page.city)}</h2>${words(page.coverage)}</section>` : ''}
${page.sections.map((item) => `<section><h2>${safe(item.heading)}</h2>${words(item.text)}</section>`).join('\n')}
${page.stat && page.statSource ? `<section><h2>${page.place ? `${safe(page.city)} by the numbers` : 'By the numbers'}</h2><p class="hq-stat">${safe(page.stat)}<small>Source: ${safe(page.statSource)}</small></p></section>` : ''}
${page.caseTitle && page.caseText ? `<section><h2>${safe(page.caseTitle)}</h2>${words(page.caseText)}</section>` : ''}
${page.faqs.length ? `<section><h2>Questions and answers</h2>${page.faqs.map((item) => `<details><summary>${safe(item.question)}</summary><p>${safe(item.answer)}</p></details>`).join('\n')}</section>` : ''}
${page.about ? `<section><h2>Need help with this?</h2><p><a href="${safe(page.about.path)}">${safe(page.about.label)}</a></p></section>` : ''}
${page.links.length ? `<section><h2>Other services</h2><ul>${page.links.map((link) => `<li><a href="${safe(link.path)}">${safe(link.label)}</a></li>`).join('')}</ul></section>` : ''}
${actions}
</main>`
  return `<!doctype html>
<html${shell.html}><head><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1">
<title>${safe(page.title)}</title><meta name="description" content="${safe(page.description.replace(/\s+/g, ' ').slice(0, 158))}">
<meta name="hq-page" content="${safe(page.kind)}"><meta name="hq-label" content="${safe(page.label)}">
<link rel="canonical" href="${safe(shell.base + page.path)}">
${shell.head}
<style>${STYLE}</style></head>
<body${shell.body}>
${shell.before}
${main}
${shell.after}
</body></html>`
}

export const samePlace = (a, b) => slugify(`${a.city}-${a.state}`) === slugify(`${b.city}-${b.state}`)
