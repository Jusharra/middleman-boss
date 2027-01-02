// The Rankings page. Refuses every request unless it carries a valid GitHub sign-in.
//   GET  /api/rankings  -> keywords, their positions over time, and the searches left
//   POST /api/rankings  { action: connect | disconnect | add | remove | check, ... }
// The SerpApi key goes in once, is encrypted, and is never sent back.
import { getUser } from '../lib/session.js'
import { AirtableError, configured, create, list, remove, removeAll } from '../lib/airtable.js'
import { checkKeyword, keepSeen, load, readKey, saveKey, shapeRankings } from '../lib/rankings.js'
import { SerpError, account } from '../lib/serp.js'
import { readSeen } from '../lib/siteStore.js'
import { MAX_ADD, cityOf, keywordLines } from '../../src/lib/rankings.js'

export const config = { path: '/api/rankings' }

const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
const isId = (v) => /^rec[A-Za-z0-9]{14}$/.test(v)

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
      return json({ keywords: shapeRankings(base).map((k) => ({ ...k, seen: seen[k.id] || null })), connected: Boolean(key), ...plan })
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
