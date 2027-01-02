import { brandFacts, generatedPages, homeIntro, renderGeneratedPage, slugify, templates } from './siteGenerator.js'

// Small batches keep each writing request well inside Netlify's 60 second limit.
export const WRITE_BATCH = 2

const clean = (value) => String(value ?? '').trim()

// The launch city's own pages: home, the area page and every service page. Everything else belongs to an added city.
export const LAUNCH = 'launch'
export const launchCity = (draft) => ({ facts: [], ...draft.launch, id: LAUNCH, city: draft.city, state: draft.state })
const isLaunch = (page) => page.id === 'home' || page.id === 'city' || page.group === 'service'

export const cityPages = (draft, locationId) => generatedPages(draft)
  .filter((page) => locationId === LAUNCH ? isLaunch(page) : page.id === locationId || page.locationId === locationId)

const allCities = (draft) => [launchCity(draft), ...(draft.locations || [])]

export const unwrittenPages = (draft, locationId) => cityPages(draft, locationId)
  .filter((page) => page.id === 'home' ? !draft.pageContent?.home?.sections?.length : !clean(draft.pageContent?.[page.id]?.intro))

// The same words with only the place swapped count as a copy.
function withoutPlace(text, page) {
  const city = clean(page.city).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
  return clean(text).replace(new RegExp(`\\b${city}\\b(?:,?\\s+${page.state}\\b)?`, 'gi'), ' ')
    .toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()
}

// What still stands between this city and being published.
export function cityIssues(draft, location) {
  const pages = cityPages(draft, location.id)
  const issues = []
  const missing = unwrittenPages(draft, location.id).length
  if (missing) issues.push(`${missing} ${missing === 1 ? 'page needs' : 'pages need'} an introduction`)
  // Compare with what is already in the site. A waiting city, or one later in the list, never holds back an approved one.
  const list = draft.locations || []
  const position = list.findIndex((item) => item.id === location.id)
  const ignored = new Set(list.filter((item, index) => item.id === location.id
    || (needsReview(item) && !item.approved) || (location.approved && index > position)).map((item) => item.id))
  const others = new Set(generatedPages(draft).filter((page) => page.group && !ignored.has(page.locationId || page.id))
    .map((page) => withoutPlace(draft.pageContent?.[page.id]?.intro || page.service?.text || (page.id === 'city' ? draft.intro : ''), page)).filter(Boolean))
  const seen = new Set()
  const copies = pages.filter((page) => {
    const text = withoutPlace(draft.pageContent?.[page.id]?.intro, page)
    if (!text) return false
    const copy = others.has(text) || seen.has(text)
    seen.add(text)
    return copy
  })
  if (copies.length) issues.push(`same text as another page: ${copies.map((page) => page.label).join('; ')}`)
  const unchecked = (location.facts || []).filter((fact) => !fact.ok).length
  if (unchecked) issues.push(`${unchecked} ${unchecked === 1 ? 'fact' : 'facts'} to check`)
  return issues
}

// Cities added here stay out of the finished site until approved. Older drafts have cities without a review step.
const needsReview = (location) => Boolean(location.servicePages || location.review)
export const isHeldBack = (draft, location) => needsReview(location)
  && !(location.approved && cityIssues(draft, location).length === 0)

export function publishablePages(draft) {
  const held = new Set((draft.locations || []).filter((location) => isHeldBack(draft, location)).map((location) => location.id))
  return generatedPages(draft).filter((page) => !held.has(page.id) && !held.has(page.locationId))
}

export function newCity({ city, state, areas = '', notes = '', servicePages = true }, id) {
  return { id, city, state, areas: clean(areas), notes: clean(notes), review: true, servicePages, approved: false, facts: [] }
}

export const updateCity = (draft, id, change) => id === LAUNCH ? { ...draft, launch: { ...draft.launch, ...change } } : ({
  ...draft, locations: (draft.locations || []).map((location) => location.id === id ? { ...location, ...change } : location),
})

export function removeCity(draft, id) {
  const gone = new Set(cityPages(draft, id).map((page) => page.id))
  const keep = (group) => Object.fromEntries(Object.entries(group || {}).filter(([key]) => !gone.has(key)))
  return {
    ...draft,
    locations: (draft.locations || []).filter((location) => location.id !== id),
    pageContent: keep(draft.pageContent),
    pagePhones: keep(draft.pagePhones),
  }
}

export function copyRequest(draft, location, pages) {
  const wanted = new Set(pages.map((page) => page.id))
  return {
    site: clean(draft.name), keyword: clean(draft.keyword),
    brand: brandFacts(draft.brand).map(([label, text]) => `${label}: ${text}`).join('\n').slice(0, 3000),
    city: location.city, state: location.state, areas: location.areas || '', notes: location.notes || '',
    pages: pages.map((page) => ({ id: page.id, role: page.id === 'home' ? 'home' : page.service ? 'service' : 'area', heading: page.heading.slice(0, 240), service: page.service?.title || '', about: page.service?.text || '' })),
    // Openings already used, so the next pages start differently.
    avoid: generatedPages(draft).filter((page) => page.group && !wanted.has(page.id))
      .map((page) => clean(draft.pageContent?.[page.id]?.intro).slice(0, 200)).filter(Boolean).slice(-20),
  }
}

// Fills gaps only: anything already typed on a page stays. New facts need a fresh approval.
export function applyCopy(draft, locationId, copy) {
  const location = allCities(draft).find((item) => item.id === locationId)
  if (!location) return draft
  let home = {}
  const pages = new Map(cityPages(draft, locationId).map((page) => [page.id, page]))
  const pageContent = { ...draft.pageContent }
  for (const { id, intro, coverage, question, answer, sections = [], more = [] } of copy.pages) {
    if (!pages.has(id)) continue
    const current = pageContent[id] || {}
    const extra = { sections: current.sections?.length ? current.sections : sections, faqs: current.faqs?.length ? current.faqs : more }
    if (id === 'home') {
      // The home page keeps its opening, coverage and first question in the site's own fields.
      home = {
        intro: !clean(draft.intro) || draft.intro === homeIntro(draft) || templates.some((item) => item.intro === draft.intro) ? intro : draft.intro,
        coverage: clean(draft.coverage) || coverage,
        faq: clean(draft.faq?.question) && !templates.some((item) => item.faq?.question === draft.faq.question) ? draft.faq : { question, answer },
      }
      pageContent.home = { ...current, ...extra }
      continue
    }
    const ownFaq = clean(current.faq?.question) || clean(current.faq?.answer)
    pageContent[id] = {
      ...current,
      ...extra,
      intro: clean(current.intro) || intro,
      coverage: clean(current.coverage) || coverage,
      faq: ownFaq ? current.faq : { question, answer },
    }
  }
  const known = new Set((location.facts || []).map((fact) => slugify(fact.text)))
  const facts = [...(location.facts || [])]
  for (const text of copy.facts) {
    if (known.has(slugify(text))) continue
    known.add(slugify(text))
    facts.push({ text, ok: false })
  }
  return updateCity({ ...draft, ...home, pageContent }, locationId, { facts, approved: false })
}

// Stand-in text for the shared demo, where there is no server to write real copy.
export const sampleCopy = (request) => ({
  pages: request.pages.map(({ id, service }) => ({
    id,
    intro: `Sample text for ${service || `the ${request.city} page`}. In HQ, this is written for ${request.city} from your notes.`,
    coverage: `Sample coverage text for ${service || request.city}${request.areas ? `, naming ${request.areas}` : ''}.`,
    question: `Sample question about ${service || request.keyword} in ${request.city}?`,
    answer: 'Sample answer.',
    sections: [
      { heading: `How ${(service || request.keyword).toLowerCase()} works`, text: 'Sample text. The AI writer explains the steps, the tools and what the customer should expect.' },
      { heading: `What to know in ${request.city}`, text: 'Sample text. The AI writer uses your notes about the city here.' },
    ],
    more: [{ question: `Sample: how do I get ready for ${(service || request.keyword).toLowerCase()}?`, answer: 'Sample answer.' }],
  })),
  facts: [`Sample fact: you serve ${request.areas || request.city}.`],
})

const words = (html) => html.replace(/<(script|style|form|nav|header|footer)\b[\s\S]*?<\/\1>/g, ' ').replace(/<[^>]+>/g, ' ').split(/\s+/).filter((word) => /[a-z]/i.test(word)).length
const THIN = 150

// What goes live: the home page, plus every page that has its own writing. Empty pages wait.
export const launchPages = (draft) => publishablePages(draft)
  .filter((page) => !page.group || clean(draft.pageContent?.[page.id]?.intro))

// What stops a site from going live, and what is only worth knowing.
export function launchCheck(draft) {
  const pages = launchPages(draft)
  const all = generatedPages(draft)
  const waiting = all.filter((page) => !pages.some((item) => item.id === page.id))
  const stops = []
  const notes = []
  if (unwrittenPages(draft, LAUNCH).some((page) => page.id === 'home')) stops.push({ text: 'Write the home page', section: 'write' })
  const unchecked = launchCity(draft).facts.filter((fact) => !fact.ok).length
  if (unchecked) stops.push({ text: `Check ${unchecked} ${unchecked === 1 ? 'fact' : 'facts'} about ${draft.city}`, section: 'write' })
  const phones = [draft.phone, ...Object.values(draft.pagePhones || {})].map((phone) => clean(phone).replace(/\D/g, '')).filter(Boolean)
  if (phones.some((phone) => !/^1?[2-9]\d{9}$/.test(phone))) stops.push({ text: 'Fix the phone number, it needs 10 digits', section: 'tracking' })
  else if (phones.some((phone) => /^1?\d{3}55501\d\d$/.test(phone))) stops.push({ text: 'Replace the sample phone number with a real one', section: 'tracking' })
  const repeat = (key) => pages.filter((page, index) => pages.findIndex((item) => slugify(item[key]) === slugify(page[key])) < index)
  const twins = [...new Set([...repeat('heading'), ...repeat('title')])]
  if (twins.length) stops.push({ text: `Give these pages their own headline: ${twins.map((page) => page.label).join('; ')}`, section: 'pageContent', pageId: twins[0].id })
  const seen = new Map()
  for (const page of pages.filter((item) => item.group)) {
    const text = withoutPlace(draft.pageContent[page.id].intro, page)
    if (seen.has(text)) stops.push({ text: `${page.label} repeats the opening of ${seen.get(text).label}`, section: 'pageContent', pageId: page.id })
    else seen.set(text, page)
  }
  if (!phones.length) notes.push({ text: 'No phone number yet, so the site only has the quote form', section: 'tracking' })
  if (!brandFacts(draft.brand).length) notes.push({ text: 'Brand facts are empty. They are what makes this site different from others', section: 'brand' })
  const thin = pages.filter((page) => page.id === 'home' || page.group).filter((page) => words(renderGeneratedPage(draft, page, { pages })) < THIN)
  if (thin.length) notes.push({ text: `${thin.length} ${thin.length === 1 ? 'page is' : 'pages are'} under ${THIN} words, starting with ${thin[0].label}`, section: 'pageContent', pageId: thin[0].id })
  if (waiting.length) notes.push({ text: `${waiting.length} ${waiting.length === 1 ? 'page is' : 'pages are'} not written or approved yet and will stay out of the site`, section: 'write' })
  return { pages, waiting, stops, notes }
}
