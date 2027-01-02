// The Rankings page. Refuses every request unless it carries a valid GitHub sign-in.
//   GET  /api/rankings  -> keywords, their positions over time, and the searches left
//   POST /api/rankings  { action: connect | disconnect | add | remove | check | readSite | compare | posted, ... }
// The SerpApi key goes in once, is encrypted, and is never sent back.
import { getUser } from '../lib/session.js'
import { AirtableError, configured, create, list, remove, removeAll } from '../lib/airtable.js'
import { checkKeyword, keepSeen, load, readKey, saveKey, shapeRankings } from '../lib/rankings.js'
import { SerpError, account } from '../lib/serp.js'
import { readRivals, readSite } from '../lib/siteRead.js'
import { dropNotes, readNotes, readResearch, readSeen, readSitePages, writeNotes, writeSitePages } from '../lib/siteStore.js'
import { day } from '../lib/shape.js'
import { MAX_ADD, cityOf, keywordLines } from '../../src/lib/rankings.js'
import { PLACES, withPlans } from '../../src/lib/seoPlan.js'
import { host } from '../../src/lib/research.js'

export const config = { path: '/api/rankings' }

const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
const isId = (v) => /^rec[A-Za-z0-9]{14}$/.test(v)

const addressesOf = (site) => [site?.fields['Custom Domain'], site?.fields['Netlify URL']].filter((address) => /^https:\/\//i.test(address || '') && host(address))

// Everything the plans are made from. A part that can't be read is left out, so the positions always show.
async function gather(keywords, sites) {
  const ids = [...new Set(keywords.map((k) => k.siteId).filter(Boolean))]
  const all = async (list, read) => Object.fromEntries((await Promise.all(list.map(async (id) => [id, await read(id).catch(() => null)]))).filter(([, value]) => value))
  const niches = (id) => sites.find((site) => site.id === id)?.fields.Niches || []
  const [pages, notes, found] = await Promise.all([all(ids, readSitePages), all(keywords.filter((k) => k.siteId).map((k) => k.id), readNotes), all([...new Set(ids.flatMap(niches))], readResearch)])
  return { sites: pages, notes, research: Object.fromEntries(ids.map((id) => [id, niches(id).map((niche) => found[niche]).filter(Boolean)])) }
}

const actions = {
  async connect({ key }) {
    const clean = String(key ?? '').trim()
    if (!/^[\w-]{20,200}$/.test(clean)) return 'That does not look like a SerpApi key. Copy it again from your SerpApi page'
    await account(clean)
    await saveKey(clean)
  },

  disconnect: () => saveKey(''),

  async add({ siteId, city, keywords }) {
    if (!isId(siteId)) return 'Pick the website'
    const where = cityOf(city)
    if (!where) return 'Write the city with its state, like Fresno, CA'
    const lines = keywordLines(keywords)
    if (!lines.length) return 'Type at least one keyword'
    if (lines.length > MAX_ADD) return `Add up to ${MAX_ADD} keywords at a time`
    const [sites, rows] = await Promise.all([list('Sites'), list('Keywords')])
    if (!sites.some((s) => s.id === siteId)) return 'That website is no longer on the list'
    const same = (a, b) => a?.trim().toLowerCase() === b.toLowerCase()
    const fresh = lines.filter((l) => !rows.some(({ fields: f }) => same(f.Keyword, l) && f.Site?.includes(siteId) && f['Search City'] === where.city))
    if (!fresh.length) return 'Those keywords are already being tracked'
    await create('Keywords', fresh.map((l) => ({ Keyword: l, Site: [siteId], 'Search City': where.city })))
  },

  async remove({ id }) {
    if (!isId(id)) return 'Unknown keyword'
    const old = (await list('Rank History')).filter((r) => r.fields.Keyword?.includes(id)).map((r) => r.id)
    await remove('Keywords', id)
    await removeAll('Rank History', old)
    await dropNotes(id).catch(() => {})
  },

  // Free: reads the owner's own pages again and notes what changed.
  async readSite({ siteId }) {
    if (!isId(siteId)) return 'Pick the website'
    const site = (await list('Sites')).find((s) => s.id === siteId)
    const addresses = addressesOf(site)
    if (!addresses.length) return 'This website has no web address in HQ yet'
    await writeSitePages(siteId, await readSite(addresses, await readSitePages(siteId), day(new Date())))
  },

  // Free: reads the business pages that were on page one at the last check.
  async compare({ id }) {
    if (!isId(id)) return 'Unknown keyword'
    const [base, seen] = await Promise.all([load(), readSeen()])
    const k = shapeRankings(base).find((x) => x.id === id)
    if (!k?.siteId || !seen[id]?.results) return 'HQ compares pages after this keyword\'s next check'
    const where = cityOf(k.city)?.city || ''
    const rivals = await readRivals(seen[id], addressesOf(base.sites.find((s) => s.id === k.siteId)).map(host), { keyword: k.keyword, city: where.slice(0, -4), state: where.slice(-2) })
    await writeNotes(id, { ...await readNotes(id), rivals })
  },

  async posted({ id, place, url }) {
    if (!isId(id) || !PLACES.includes(place)) return 'Unknown post'
    if (!(await list('Keywords')).some((row) => row.id === id)) return 'That keyword is no longer on the list'
    const notes = await readNotes(id) || {}
    const { [place]: old, ...others } = notes.posts || {}
    if (url === null) return void await writeNotes(id, { ...notes, posts: others })
    let link
    try { link = new URL(String(url ?? '').trim()) } catch { return 'Paste the link to your post' }
    if (link.protocol !== 'https:' || link.href.length > 500) return 'Paste the link to your post. It starts with https'
    await writeNotes(id, { ...notes, posts: { ...others, [place]: { url: link.href, date: old?.date || day(new Date()) } } })
  },

  async check({ id }) {
    const key = await readKey()
    if (!key) return 'Connect SerpApi first'
    const base = await load()
    const k = shapeRankings(base).find((x) => x.id === id)
    if (!k) return 'That keyword is no longer on the list'
    if (!k.siteId) return 'Pick a website for this keyword first'
    await keepSeen([[k.id, await checkKeyword(key, k, base)]], base.keywords.map((row) => row.id))
  },
}

export default async (req) => {
  if (!getUser(req)) return json({ error: 'Sign in first' }, 401)
  if (!configured()) return json({ error: 'Airtable is not connected yet' }, 501)
  try {
    if (req.method === 'GET') {
      const [base, key, seen] = await Promise.all([load(), readKey(), readSeen().catch(() => ({}))])
      const plan = key ? await account(key).catch((e) => ({ problem: e.message })) : {}
      const keywords = shapeRankings(base).map((k) => ({ ...k, seen: seen[k.id] || null }))
      return json({ ...withPlans(keywords, await gather(keywords, base.sites)), connected: Boolean(key), ...plan })
    }
    if (req.method !== 'POST') return json({ error: 'Use GET or POST' }, 405)
    if (!req.headers.get('content-type')?.startsWith('application/json')) return json({ error: 'Send JSON' }, 415)
    const body = await req.json().catch(() => null)
    if (!body || !Object.hasOwn(actions, body.action)) return json({ error: 'Unknown change' }, 400)
    const problem = await actions[body.action](body)
    return problem ? json({ error: problem }, 400) : json({ ok: true })
  } catch (e) {
    if (e instanceof SerpError) return json({ error: e.message, kind: e.kind }, 502)
    if (e instanceof AirtableError) return json({ error: e.message }, 502)
    throw e
  }
}
