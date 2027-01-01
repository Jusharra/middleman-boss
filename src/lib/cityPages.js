import { generatedPages, slugify } from './siteGenerator.js'

// Small batches keep each writing request well inside Netlify's 60 second limit.
export const WRITE_BATCH = 3

const clean = (value) => String(value ?? '').trim()

export const cityPages = (draft, locationId) => generatedPages(draft)
  .filter((page) => page.id === locationId || page.locationId === locationId)

export const unwrittenPages = (draft, locationId) => cityPages(draft, locationId)
  .filter((page) => !clean(draft.pageContent?.[page.id]?.intro))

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
    || (item.servicePages && !item.approved) || (location.approved && index > position)).map((item) => item.id))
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

// Cities added with their own service pages stay out of the finished site until approved.
export const isHeldBack = (draft, location) => Boolean(location.servicePages)
  && !(location.approved && cityIssues(draft, location).length === 0)

export function publishablePages(draft) {
  const held = new Set((draft.locations || []).filter((location) => isHeldBack(draft, location)).map((location) => location.id))
  return generatedPages(draft).filter((page) => !held.has(page.id) && !held.has(page.locationId))
}

export function newCity({ city, state, areas = '', notes = '' }, id) {
  return { id, city, state, areas: clean(areas), notes: clean(notes), servicePages: true, approved: false, facts: [] }
}

export const updateCity = (draft, id, change) => ({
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
    city: location.city, state: location.state, areas: location.areas || '', notes: location.notes || '',
    pages: pages.map((page) => ({ id: page.id, service: page.service?.title || '', about: page.service?.text || '' })),
    // Openings already used, so the next pages start differently.
    avoid: generatedPages(draft).filter((page) => page.group && !wanted.has(page.id))
      .map((page) => clean(draft.pageContent?.[page.id]?.intro).slice(0, 200)).filter(Boolean).slice(-20),
  }
}

// Fills gaps only: anything already typed on a page stays. New facts need a fresh approval.
export function applyCopy(draft, locationId, copy) {
  const location = (draft.locations || []).find((item) => item.id === locationId)
  if (!location) return draft
  const pages = new Map(cityPages(draft, locationId).map((page) => [page.id, page]))
  const pageContent = { ...draft.pageContent }
  for (const { id, intro, coverage, question, answer } of copy.pages) {
    if (!pages.has(id)) continue
    const current = pageContent[id] || {}
    const ownFaq = clean(current.faq?.question) || clean(current.faq?.answer)
    pageContent[id] = {
      ...current,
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
  return updateCity({ ...draft, pageContent }, locationId, { facts, approved: false })
}

// Stand-in text for the shared demo, where there is no server to write real copy.
export const sampleCopy = (request) => ({
  pages: request.pages.map(({ id, service }) => ({
    id,
    intro: `Sample text for ${service || `the ${request.city} page`}. In HQ, this is written for ${request.city} from your notes.`,
    coverage: `Sample coverage text for ${service || request.city}${request.areas ? `, naming ${request.areas}` : ''}.`,
    question: `Sample question about ${service || request.keyword} in ${request.city}?`,
    answer: 'Sample answer.',
  })),
  facts: [`Sample fact: you serve ${request.areas || request.city}.`],
})
