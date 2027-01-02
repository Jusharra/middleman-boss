// What Google shows for a niche, so a campaign and its cities are picked from real results. Saved, so looking again costs nothing.
//   GET  /api/campaign-research                    -> the best checked cities of every niche, and how many were checked, for the Campaigns page
//   GET  /api/campaign-research?niche=<record id>  -> what is saved, and the searches left this month
//   POST /api/campaign-research { action: 'look', niche, keyword }               -> 2 searches: interest by state, and keyword ideas
//   POST /api/campaign-research { action: 'check', niche, keyword, city, state } -> 1 search: who is on page one there
//   GET  /api/campaign-research?credits=1         -> the searches left this month, which costs no search
//   GET  /api/campaign-research?jobs=1            -> niches being researched, and results not opened yet
//   POST /api/campaign-research { action: 'job', niche, state, problem } -> running, done, stopped, or seen
import { bestOf } from '../../src/lib/research.js'
import { AirtableError, configured, list } from '../lib/airtable.js'
import { readKey } from '../lib/rankings.js'
import { SerpError, account, pageOne, stateInterest, suggestions } from '../lib/serp.js'
import { getUser } from '../lib/session.js'
import { readJobs, readResearch, writeJobs, writeResearch } from '../lib/siteStore.js'

export const config = { path: '/api/campaign-research' }
const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
const isId = (id) => /^rec[A-Za-z0-9]{14}$/.test(id || '')
const clean = (value, max) => typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : ''
const empty = { keyword: '', looked: '', states: {}, ideas: [], checks: {} }
const KEEP = 60

export default async (req) => {
  if (!getUser(req)) return json({ error: 'Sign in to HQ first.' }, 401)
  if (!configured()) return json({ error: 'Airtable is not connected yet.' }, 501)
  const url = new URL(req.url)
  try {
    if (req.method === 'GET') {
      if (url.searchParams.get('jobs')) return json({ jobs: await readJobs() })
      if (url.searchParams.get('credits')) {
        const key = await readKey()
        return json({ connected: Boolean(key), ...(key && await account(key).catch((error) => ({ problem: `${error.message}.` }))) })
      }
      const id = url.searchParams.get('niche')
      if (id === null) {
        const saved = await Promise.all((await list('Niches')).map(async (row) => [row.id, await readResearch(row.id)]))
        const known = saved.filter(([, found]) => found).map(([niche, found]) => [niche, bestOf(found)])
        return json({ best: Object.fromEntries(known.map(([niche, cities]) => [niche, cities.slice(0, 3)])), checked: Object.fromEntries(known.map(([niche, cities]) => [niche, cities.length])) })
      }
      if (!isId(id)) return json({ error: 'Choose a niche.' }, 400)
      const [research, key] = await Promise.all([readResearch(id), readKey()])
      const plan = key && url.searchParams.get('plan') ? await account(key).catch((error) => ({ problem: error.message })) : {}
      return json({ research: research || empty, connected: Boolean(key), ...plan })
    }
    if (req.method !== 'POST') return json({ error: 'Use GET or POST.' }, 405)
    if (req.headers.get('origin') !== url.origin) return json({ error: 'Research campaigns from HQ.' }, 403)
    const body = await req.json().catch(() => null)
    if (body?.action === 'job') {
      if (!isId(body.niche) || !['running', 'done', 'stopped', 'seen'].includes(body.state)) return json({ error: 'Choose a niche.' }, 400)
      const found = body.state === 'done' ? await readResearch(body.niche) : null
      const { [body.niche]: old, ...others } = await readJobs()
      const jobs = body.state === 'seen' ? others : {
        ...others, [body.niche]: {
          state: body.state, at: new Date().toISOString(), ...(body.state !== 'done' && (body.goal || old?.goal) > 0 && { goal: Math.floor(body.goal || old.goal) }),
          ...(found && { best: bestOf(found)[0] || null, ideas: found.ideas.length }), ...(body.state === 'stopped' && { problem: clean(body.problem, 200) }),
        },
      }
      await writeJobs(jobs)
      return json({ jobs })
    }
    const keyword = clean(body?.keyword, 80)
    if (!isId(body?.niche) || !['look', 'check'].includes(body.action) || !keyword) return json({ error: 'Choose a niche and type what customers search for.' }, 400)
    const city = clean(body.city, 80)
    const state = clean(body.state, 2).toUpperCase()
    if (body.action === 'check' && (!city || !/^[A-Z]{2}$/.test(state))) return json({ error: 'Choose a city.' }, 400)
    const [niches, key] = await Promise.all([list('Niches'), readKey()])
    if (!niches.some((row) => row.id === body.niche)) return json({ error: 'That niche is no longer on your list.' }, 400)
    if (!key) return json({ error: 'Connect SerpApi on the Rankings page first.' }, 503)

    let change
    if (body.action === 'look') {
      const [states, ideas] = await Promise.allSettled([stateInterest(key, keyword), suggestions(key, keyword)])
      if (states.status === 'rejected' && ideas.status === 'rejected') throw states.reason
      change = (old) => ({
        ...old, keyword, looked: new Date().toISOString(), states: states.value || (old.keyword === keyword ? old.states : {}), ideas: ideas.value || (old.keyword === keyword ? old.ideas : []),
        warning: states.status === 'rejected' ? 'Google Trends did not answer, so interest by state is missing. Try again in a minute.' : ideas.status === 'rejected' ? 'Keyword ideas are missing. Try again in a minute.' : '',
      })
    } else {
      const found = { ...await pageOne(key, { keyword, city, state }), at: new Date().toISOString() }
      const name = `${city}, ${state}|${keyword.toLowerCase()}`
      const same = (item) => item.city === city && item.state === state && item.keyword.toLowerCase() === keyword.toLowerCase()
      change = (old) => {
        const sorted = Object.entries({ ...old.checks, [name]: found }).sort((a, b) => b[1].at.localeCompare(a[1].at))
        const past = [...(old.past || []).filter((item) => !same(item)), ...sorted.slice(KEEP).map(([, item]) => ({ city: item.city, state: item.state, keyword: item.keyword, room: item.room }))]
        return { ...old, checks: Object.fromEntries(sorted.slice(0, KEEP)), past }
      }
    }
    // Read again just before saving, so another check that finished meanwhile is kept.
    const research = change({ ...empty, ...await readResearch(body.niche) })
    await writeResearch(body.niche, research)
    const jobs = await readJobs()
    if (jobs[body.niche]?.state === 'running') await writeJobs({ ...jobs, [body.niche]: { ...jobs[body.niche], at: new Date().toISOString() } })
    return json({ research })
  } catch (error) {
    if (error instanceof SerpError) return json({ error: `${error.message}.`, kind: error.kind }, 502)
    if (error instanceof AirtableError) return json({ error: error.message }, 502)
    console.error('campaign-research failed', error.message)
    return json({ error: 'HQ could not save this research. Try again in a minute.' }, 502)
  }
}
