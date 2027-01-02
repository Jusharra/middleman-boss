// Reads a finished page the way a search engine does: title, headings, words, questions and links.
import { generatedPages, pageTitle, renderGeneratedPage, slugify, TITLE_MAX } from './siteGenerator.js'
import { launchPages } from './cityPages.js'
import { articlesOf } from './articles.js'

const plain = (html) => html.replace(/<[^>]+>/g, ' ').replace(/&amp;/g, '&').replace(/&#39;/g, "'").replace(/&quot;/g, '"').replace(/\s+/g, ' ').trim()
const all = (html, tag) => [...html.matchAll(new RegExp(`<${tag}\\b[^>]*>([\\s\\S]*?)</${tag}>`, 'g'))].map(([, text]) => plain(text))
const stems = (text) => slugify(text).split('-').filter((word) => word.length > 2 && !['and', 'the', 'for', 'service', 'services'].includes(word)).map((word) => word.replace(/s$/, ''))
const covers = (text, wanted) => { const have = stems(text); return stems(wanted).every((word) => have.includes(word)) }

// What each page should be found for. Guides answer a question, so their title is the search.
export const pageSearch = (draft, page) => page.group === 'extra' || page.group === 'article' ? page.extra.title : page.service?.title || draft.keyword

export function readPage(draft, page, pages) {
  const html = renderGeneratedPage(draft, page, { pages })
  const main = /<main>([\s\S]*)<\/main>/.exec(html)[1].replace(/<form[\s\S]*?<\/form>/g, ' ')
  return {
    title: pageTitle(draft, page), description: plain(/<meta name="description" content="([^"]*)"/.exec(html)[1]), h1: all(main, 'h1'), h2: all(main, 'h2'), h3: all(main, 'h3'),
    words: plain(main).split(' ').filter((word) => /[a-z]/i.test(word)).length, questions: (main.match(/<summary/g) || []).length,
    links: [...new Set([...main.matchAll(/href="(\/[^"]*)"/g)].map(([, path]) => path))].filter((path) => path !== page.path), html,
  }
}

// The same checks for a page HQ made and for a page that is already live.
function judge(found, { search, city, count, own, faq }) {
  return [
    ['The Google title says what people search', covers(found.title, search), `Use “${search}” in the title`, 'seo'],
    [`The title fits in Google (${found.title.length} letters)`, found.title.length <= TITLE_MAX + 8, 'Google will cut this title. Make it shorter', 'seo'],
    ...(city ? [['The title names the city', covers(found.title, city), `Add ${city} to the title`, 'seo']] : []),
    ['The main heading (H1) says it too', found.h1.length === 1 && covers(found.h1[0], search), `Put “${search}” in the headline`, own],
    ['The section headings (H2) cover the subject', found.h2.length >= 3, 'Write this page, or add sections to it', own],
    ['It answers questions', found.questions > 0, 'Add a question and answer', faq],
    ['It links to other pages of the site', found.links.length >= 3, 'Add services, cities or guides to link to', 'services'],
    ['There is enough to read', found.words >= 250, `Only ${found.words} words. Write more that helps the customer`, own],
    ['It does not repeat the search too often', count <= 4 + found.words / 45, `“${search}” appears ${count} times. Say it in other words`, own],
  ].map(([label, ok, fix, section]) => ({ label, ok, fix, section }))
}

// Each item: what was checked, whether it is fine, and where to fix it.
export function checkPage(draft, page, pages = generatedPages(draft)) {
  const found = readPage(draft, page, pages)
  const search = pageSearch(draft, page)
  const local = ['home', 'city'].includes(page.id) || ['service', 'location', 'city-service'].includes(page.group)
  const own = page.id === 'home' ? 'homepage' : 'pageContent'
  const count = (found.html.replace(/<[^>]+>/g, ' ').toLowerCase().match(new RegExp(`\\b${slugify(search).replace(/-/g, '[\\s-]+')}\\b`, 'g')) || []).length
  const checks = judge(found, { search, city: local && page.city, count, own, faq: page.id === 'home' ? 'faq' : 'pageContent' })
  return { ...found, search, checks, score: Math.round(checks.filter((item) => item.ok).length / checks.length * 100) }
}

// The site seen from above: what each service has behind it, and which pages nothing links to.
export function siteMap(draft) {
  const pages = launchPages(draft)
  const read = new Map(pages.map((page) => [page.id, readPage(draft, page, pages)]))
  const into = (path) => [...read.values()].filter((item) => item.links.includes(path)).length
  const articles = articlesOf(draft)
  return {
    live: pages.length,
    topics: draft.services.map((service) => ({ id: service.id, title: service.title, written: read.has(service.id), questions: read.get(service.id)?.questions || 0, guides: articles.filter((item) => item.serviceId === service.id).length, links: read.has(service.id) ? into(pages.find((page) => page.id === service.id).path) : 0 })),
    alone: pages.filter((page) => page.id !== 'home' && page.id !== 'contact' && !into(page.path)).map((page) => page.label),
  }
}

// A live page, as Quick Edit opened it. `doc` is the page read by the browser.
export function checkLive(doc, { search, city = '', path = '/' }) {
  const text = (node) => (node?.textContent || '').replace(/\s+/g, ' ').trim()
  const body = doc.body.cloneNode(true)
  body.querySelectorAll('script, style, noscript, form, header, nav, footer').forEach((node) => node.remove())
  const list = (tag) => [...body.querySelectorAll(tag)].map(text).filter(Boolean)
  const words = [...body.querySelectorAll('*')].flatMap((node) => [...node.childNodes].filter((child) => child.nodeType === 3).map((child) => child.data)).join(' ')
  const plainPath = (value) => value.replace(/index\.html?$|\.html?$|\/$/g, '') || '/'
  const links = [...new Set([...body.querySelectorAll('a[href]')].map((node) => node.getAttribute('href')).filter((href) => /^(?:\/(?!\/)|[\w-]+(?:\/|\.html))/.test(href) && !/^(?:tel|mailto|sms):/.test(href)).map((href) => plainPath(href.split(/[?#]/)[0])))].filter((href) => href !== plainPath(path))
  const found = {
    title: text(doc.querySelector('title')), description: doc.querySelector('meta[name=description]')?.getAttribute('content') || '', h1: list('h1'), h2: list('h2'), h3: list('h3'),
    words: words.split(/\s+/).filter((word) => /[a-z]/i.test(word)).length, questions: body.querySelectorAll('summary').length + list('h3').concat(list('h4'), list('button'), list('dt')).filter((line) => line.endsWith('?')).length, links,
  }
  const count = (words.toLowerCase().match(new RegExp(`\\b${slugify(search).replace(/-/g, '[\\s-]+')}\\b`, 'g')) || []).length
  const pictures = [...body.querySelectorAll('img')]
  const bare = pictures.filter((node) => !node.getAttribute('alt')?.trim()).length
  const checks = [...judge(found, { search, city, count, own: 'content', faq: 'faq' }),
    { label: 'It has a description for Google', ok: found.description.length > 50, fix: 'Write a description of one or two sentences', section: 'search' },
    { label: 'Its photos say what they show', ok: !bare, fix: `${bare} ${bare === 1 ? 'photo has' : 'photos have'} no words that say what it shows`, section: 'proof' },
  ].map((item) => item.section === 'seo' ? { ...item, section: 'search' } : item)
  return { ...found, search, checks, score: Math.round(checks.filter((item) => item.ok).length / checks.length * 100) }
}
