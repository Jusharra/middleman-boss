import { articlesOf } from './articles.js'
import { cityWork, launchCheck, LOCATION_TARGET, proofGaps } from './cityPages.js'
import { brandFacts } from './siteGenerator.js'
import { draftProof, pageWork, realReviews, workOn } from './proof.js'
import { servicePages } from './siteEditor.js'

// The same five phases for every website: new ones in the Website Builder, live ones in Quick Edit.
// A new phase or step belongs here, so that no website is left without it.
export const TARGETS = { services: 15, locations: LOCATION_TARGET, guides: 5, brand: 3 }
const names = { pages: 'Plan pages', business: 'Business details', writing: 'Write', proof: 'Photos & proof', live: 'Go live' }
const SAMPLE_PHONE = /^1?\d{3}55501\d\d$/
const digits = (value) => String(value ?? '').replace(/\D/g, '')

const count = (id, text, have, want, rest) => ({ id, text, have, want, done: have >= want, ...rest })
const build = (steps) => Object.entries(names).map(([id, label]) => {
  const items = steps[id].filter(Boolean)
  return { id, label, items, left: items.filter((item) => !item.done).length }
})
// Where they are now: the first phase with something left.
export const currentPhase = (phases) => phases.find((phase) => phase.left) || phases.at(-1)
export const progress = (phases) => {
  const items = phases.flatMap((phase) => phase.items)
  return Math.round(items.reduce((sum, item) => sum + (item.done ? 1 : item.want ? item.have / item.want : 0), 0) / items.length * 100)
}

const contact = ({ phone, address, email, go }) => [
  { id: 'phone', text: !digits(phone) ? 'Add the phone number' : SAMPLE_PHONE.test(digits(phone)) ? 'Replace the sample phone number' : 'Phone number', done: Boolean(digits(phone)) && !SAMPLE_PHONE.test(digits(phone)), section: go },
  { id: 'address', text: 'Business address in the footer and on Contact', done: Boolean(address?.trim()), section: 'details' },
  { id: 'email', text: 'Email customers see', done: Boolean(email?.trim()), section: 'details' },
]

export function draftPhases(draft, { requestEmail = '', live = false } = {}) {
  const check = launchCheck(draft)
  const work = cityWork(draft)
  const empty = work.reduce((sum, item) => sum + item.unwritten.length, 0)
  const facts = work.reduce((sum, item) => sum + item.facts, 0)
  const home = !check.stops.some((stop) => stop.text === 'Write the home page')
  const proof = proofGaps(draft)
  const phases = build({
    pages: [
      count('services', 'Service pages', draft.services.length, TARGETS.services, { section: 'services' }),
      count('locations', 'Location pages', 1 + (draft.locations?.length || 0), TARGETS.locations, { section: 'locations' }),
      count('guides', 'Guides that answer longer questions', articlesOf(draft).length, TARGETS.guides, { section: 'articles' }),
    ],
    business: [
      count('brand', 'Brand facts, only what is true', brandFacts(draft.brand).length, TARGETS.brand, { section: 'brand' }),
      ...contact({ phone: draft.phone, address: draft.showAddress ? draft.businessAddress : '', email: draft.publicEmail, go: 'tracking' }),
      { id: 'requests', text: requestEmail ? `Form requests go to ${requestEmail}` : 'Choose the inbox for form requests', done: Boolean(requestEmail), section: 'tracking' },
    ],
    writing: [
      { id: 'home', text: 'Write the home page', done: home, must: true, section: 'write' },
      { id: 'write', text: empty ? `Write ${empty} more ${empty === 1 ? 'page' : 'pages'}` : 'Every page is written', done: !empty, section: 'write' },
      { id: 'facts', text: facts ? `Check ${facts} ${facts === 1 ? 'fact' : 'facts'}` : 'Facts are checked', done: !facts && !empty, section: 'write' },
    ],
    proof: [
      { id: 'jobs', text: 'Before and after job on the home page', done: pageWork(draft, { id: 'home' }).length > 0, section: 'proof' },
      { id: 'reviews', text: 'Real reviews on the home page', done: realReviews(draftProof(draft).reviews).length > 0, section: 'proof' },
      count('proof', 'Pages with a real stat, case study or project', proof.filter((item) => item.missing.length < 3).length, proof.length, { section: 'proof' }),
    ],
    live: [{ id: 'publish', text: live ? 'The website is live' : 'Publish the website', done: live }],
  })
  return { phases, check }
}

// `home` is the home page as Quick Edit last read it. `forms` is where its requests go, when Netlify knows the website.
export function sitePhases(page, { business, home, forms, changes = 0, city = null, made = [], planned = { empty: [], waiting: [] }, facts = {} }) {
  const fresh = (kind) => made.filter((item) => item.group === kind).length
  const services = servicePages(page.pages, page.cities).length + fresh('service')
  const guides = page.pages.filter((path) => /^\/(?:guides?|blog|articles?|news|resources?)\/[^/]/i.test(path)).length + fresh('article')
  const locations = page.cities ? page.cities.cities.length : page.pages.filter((path) => /^\/(?:locations?|areas?|service-areas?|cities)\/[^/]/i.test(path)).length + fresh('location')
  const phases = build({
    pages: [
      count('services', 'Service pages', services, TARGETS.services, { section: 'services' }),
      count('locations', 'Location pages', locations, TARGETS.locations, { section: 'locations' }),
      count('guides', 'Guides that answer longer questions', guides, TARGETS.guides, { section: 'articles' }),
    ],
    business: [
      count('brand', 'Brand facts, only what is true', brandFacts(facts).length, TARGETS.brand, { section: 'brand' }),
      ...contact({ ...business, go: 'details' }),
      forms && { id: 'requests', text: forms.on && forms.email ? `Form requests go to ${forms.email}` : 'Choose the inbox for form requests', done: Boolean(forms.on && forms.email), section: 'details' },
    ],
    writing: [
      planned.empty.length > 0 && { id: 'write', text: `Write ${planned.empty.length} new ${planned.empty.length === 1 ? 'page' : 'pages'}`, done: false, section: 'write' },
      planned.waiting.length > 0 && { id: 'facts', text: `Check the facts on ${planned.waiting.length} new ${planned.waiting.length === 1 ? 'page' : 'pages'}`, done: false, section: 'write' },
      city && !city.approved && { id: 'city', text: `Finish the pages for ${city.name}`, done: false, section: 'locations' },
      home && { id: 'words', text: 'Home page words', done: home.fields.some((field) => !['title', 'description'].includes(field.kind)), section: 'homepage', path: '/' },
      home && { id: 'faq', text: 'Questions and answers on the home page', done: home.fields.some((field) => field.zone === 'faq'), section: 'faq', path: '/' },
    ],
    proof: [
      !home && { id: 'reading', text: 'Reading the home page', done: false },
      home && { id: 'photos', text: 'Photos on the home page', done: home.images.some((image) => !image.top), section: 'proof', path: '/' },
      home && { id: 'jobs', text: 'Before and after job on the home page', done: workOn(home.proof?.projects, '/').length > 0, section: 'proof', path: '/' },
      home && { id: 'reviews', text: 'Real reviews on the home page', done: realReviews(home.proof?.reviews).length > 0 || home.fields.some((field) => field.zone === 'proof'), section: 'proof', path: '/' },
    ],
    live: [
      { id: 'online', text: 'The website is live', done: true },
      { id: 'publish', text: changes ? `Publish ${changes} ${changes === 1 ? 'change' : 'changes'}` : 'No changes waiting', done: !changes, section: 'changes' },
    ],
  })
  return { phases }
}
