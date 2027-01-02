// Asks SerpApi what Google shows for a keyword in a city. The key stays on the server and is never logged.
import { DEPTH, PER_KEYWORD, cityOf, stateCode } from '../../src/lib/rankings.js'
import { readPageOne } from '../../src/lib/research.js'

const HOST = 'https://serpapi.com'
const WAIT = 7000

// kind: key (the account does not work), limit (out of searches), keyword (only this keyword is the problem), busy (try later)
export class SerpError extends Error {
  constructor(message, kind) {
    super(message)
    this.kind = kind
  }
}

async function ask(path, params, wait = WAIT) {
  const url = new URL(path, HOST)
  for (const [k, v] of Object.entries(params)) url.searchParams.set(k, v)
  let res, body
  try {
    res = await fetch(url, { signal: AbortSignal.timeout(wait) })
    body = await res.json()
  } catch {
    throw new SerpError('SerpApi took too long to answer. Try again in a minute', 'busy')
  }
  if (res.status === 401 || res.status === 403) throw new SerpError('SerpApi refused the key. Copy it again from your SerpApi page', 'key')
  if (res.status === 429) throw new SerpError(/run out/i.test(body.error) ? 'This month\'s free searches are used up. Checks start again when they renew' : 'Too many searches this hour. HQ will carry on later', 'limit')
  if (res.status === 400) throw new SerpError('Google could not be searched from that city. Check the spelling', 'keyword')
  if (!res.ok || body.search_metadata?.status === 'Error') throw new SerpError('SerpApi could not finish that search. Try again in a minute', 'busy')
  return body
}

export async function account(key) {
  const a = await ask('/account.json', { api_key: key })
  return { left: Number(a.total_searches_left) || 0, perMonth: Number(a.searches_per_month) || 0 }
}

const FEATURES = {
  ai_overview: 'AI Overview', ads: 'Ads', local_ads: 'Ads', local_results: 'Map pack', answer_box: 'Featured answer', related_questions: 'People also ask', knowledge_graph: 'Business panel',
  inline_videos: 'Videos', inline_images: 'Images', discussions_and_forums: 'Forums', top_stories: 'News', shopping_results: 'Shopping', inline_shopping: 'Shopping',
}
const filled = (v) => (Array.isArray(v) ? v.length > 0 : v && typeof v === 'object' ? Object.keys(v).length > 0 : Boolean(v))
export const featuresOf = (page) => [...new Set(Object.keys(FEATURES).filter((k) => filled(page[k])).map((k) => FEATURES[k]))]

const hostOf = (link) => {
  try {
    return new URL(link).hostname.replace(/^www\./, '').toLowerCase()
  } catch {
    return ''
  }
}

const google = (key, keyword, location) => ({ engine: 'google', q: keyword, location, google_domain: 'google.com', gl: 'us', hl: 'en', api_key: key })

// One search: who is on page one for a service in a city.
export async function pageOne(key, { keyword, city, state }) {
  const where = cityOf(`${city}, ${state}`)
  if (!where) throw new SerpError('Choose a city with its state', 'keyword')
  const search = keyword.toLowerCase().includes(city.toLowerCase()) ? keyword : `${keyword} ${city}`
  return { search, ...readPageOne(await ask('/search.json', google(key, search, where.location), 20_000), { keyword, city, state }) }
}

// One search: how much each state looks for this, next to the state that looks for it the most (100). From Google Trends, last 12 months.
export async function stateInterest(key, keyword) {
  const found = await ask('/search.json', { engine: 'google_trends', q: keyword.slice(0, 100), data_type: 'GEO_MAP_0', geo: 'US', region: 'REGION', date: 'today 12-m', include_low_search_volume: 'true', hl: 'en', api_key: key }, 20_000)
  return Object.fromEntries((found.interest_by_region || []).map((item) => [stateCode(item.location), Number(item.extracted_value)]).filter(([state, value]) => state && Number.isFinite(value)))
}

// One search: what Google suggests as people type. Higher means Google offers it sooner.
export async function suggestions(key, keyword) {
  const found = await ask('/search.json', { engine: 'google_autocomplete', q: `${keyword} `, gl: 'us', hl: 'en', api_key: key }, 20_000)
  return [...new Set((found.suggestions || []).map((item) => item.value).filter((text) => typeof text === 'string' && text.trim()))].slice(0, 15)
}

// Reads up to 3 pages of Google and stops as soon as the site turns up, to save searches.
export async function findRank(key, { keyword, city, sites }) {
  const hosts = sites.map(hostOf).filter(Boolean)
  const where = cityOf(city)
  if (!where) throw new SerpError('Write the city with its state, like Fresno, CA', 'keyword')
  if (!hosts.length) throw new SerpError('This website has no web address in HQ yet', 'keyword')
  const mine = (link) => hosts.includes(hostOf(link))
  const out = { position: null, map: null, features: [], page: '' }
  let above = 0
  for (let n = 0; n < PER_KEYWORD; n++) {
    const page = await ask('/search.json', { ...google(key, keyword, where.location), ...(n && { start: n * 10 }) })
    if (!n) {
      out.features = featuresOf(page)
      const name = where.city.slice(0, -4)
      out.seen = readPageOne(page, { keyword, city: name, state: where.city.slice(-2) })
      const at = (page.local_results?.places || []).findIndex((p) => mine(p.links?.website || p.website))
      if (at >= 0) out.map = at + 1
    }
    const results = page.organic_results || []
    const at = results.findIndex((r) => mine(r.link))
    if (at >= 0 && above + at < DEPTH) return { ...out, position: above + at + 1, page: results[at].link }
    above += results.length
    if (!results.length || above >= DEPTH) break
  }
  return out
}
