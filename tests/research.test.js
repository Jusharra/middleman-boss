import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { readFileSync } from 'node:fs'
import research from '../netlify/functions/campaign-research.js'
import rankings from '../netlify/functions/rankings.js'
import { sessionCookie } from '../netlify/lib/session.js'
import { useStore, writeResearch } from '../netlify/lib/siteStore.js'
import { areaOf, findCity, loadCities, miles, nearby } from '../src/lib/cities.js'
import { bestOf, citiesToCheck, creditState, lineOf, within, newCities, firstCities, nextSteps, nicheRules, rankCities, researchNotice, opportunity, readPageOne, ruleFor, scoreCity } from '../src/lib/research.js'
import { fakeAirtable, ids } from './fixtures.js'

const hq = 'https://hq.example'
const KEY = 'k'.repeat(64)
const all = await loadCities(async () => JSON.parse(readFileSync(new URL('../src/lib/usCities.json', import.meta.url))))
const organic = [
  { title: 'Sewer Line Repair Columbia SC | Acme', link: 'https://acme.example/' }, { title: 'Top 10 Sewer Line Repair in Columbia', link: 'https://www.yelp.com/search' },
  { title: 'Who fixes sewers?', link: 'https://www.reddit.com/r/columbiasc' }, { title: 'Plumbers', link: 'https://plumb.example' },
]
let air, asked, broken, left = 100
beforeEach(() => {
  Object.assign(process.env, { GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 's', ADMIN_GITHUB_USERS: 'boss', SESSION_SECRET: 'x'.repeat(32), AIRTABLE_TOKEN: 't', AIRTABLE_BASE_ID: 'b' })
  const items = new Map()
  useStore((name) => ({ async setJSON(key, value) { items.set(name + key, JSON.stringify(value)) }, async get(key) { return JSON.parse(items.get(name + key) || 'null') } }))
  air = fakeAirtable()
  Object.assign(air.tables, { Connections: [], Keywords: [{ id: 'rec' + 'K'.repeat(14), fields: { Keyword: 'sewer line repair columbia', Site: [ids.site], 'Search City': 'Columbia, SC' } }], 'Rank History': [] })
  air.tables.Sites[0].fields['Netlify URL'] = 'https://mine.example'
  asked = []
  broken = ''
  globalThis.fetch = async (to, options) => {
    const url = new URL(to)
    if (url.hostname !== 'serpapi.com') return air.handler(to, options)
    if (url.pathname === '/account.json') return Response.json({ total_searches_left: left, searches_per_month: 250 })
    const engine = url.searchParams.get('engine')
    asked.push(Object.fromEntries(url.searchParams))
    if (engine === broken) return Response.json({ error: 'x' }, { status: 500 })
    if (engine === 'google_trends') return Response.json({ interest_by_region: [{ location: 'South Carolina', extracted_value: 80 }, { location: 'Puerto Rico', extracted_value: 9 }] })
    if (engine === 'google_autocomplete') return Response.json({ suggestions: [{ value: 'sewer line repair cost' }, { value: 'sewer line repair cost' }] })
    return Response.json({ organic_results: url.searchParams.get('start') ? [] : organic, related_questions: [{ question: 'Who pays for a sewer line?' }], related_searches: [{ query: 'trenchless sewer' }] })
  }
})
const call = async (handler, path, body, { cookie = sessionCookie({ id: 1, login: 'boss' }).split(';')[0], origin = hq } = {}) => {
  const answer = await handler(new Request(hq + path, { headers: { cookie, origin, 'content-type': 'application/json' }, ...(body && { method: 'POST', body: JSON.stringify(body) }) }))
  return { status: answer.status, data: await answer.json() }
}
const look = { action: 'look', niche: ids.niche, keyword: 'sewer line repair' }
const connect = () => call(rankings, '/api/rankings', { action: 'connect', key: KEY })

test('towns near a city come from the same state, nearest ring and biggest first', () => {
  const columbia = findCity(all, 'columbia', 'sc')
  const towns = nearby(all, columbia)
  assert.equal(towns.length, 14)
  assert.ok(towns.every((town) => town.state === 'SC' && town.city !== 'Columbia' && town.miles < 101))
  assert.ok(towns.some((town) => town.city === 'Lexington'))
  assert.ok(Math.abs(miles(findCity(all, 'Dayton', 'OH'), findCity(all, 'Columbus', 'OH')) - 67) < 6)
  assert.ok(areaOf(all, findCity(all, 'Dayton', 'OH')).people > 400_000)
  assert.deepEqual(nearby(all, { city: 'Nowhere', state: 'SC' }), [])
})

test('page one is read as businesses, directories and places to post', () => {
  const seen = readPageOne({ organic_results: organic }, { keyword: 'sewer line repair', city: 'Columbia', state: 'SC' })
  assert.deepEqual([seen.businesses, seen.directories, seen.posts, seen.exact], [2, 1, ['Reddit'], 1])
  const packed = readPageOne({ organic_results: Array(10).fill(organic[0]) }, { keyword: 'sewer line repair', city: 'Columbia' })
  assert.ok(seen.room > packed.room)
  assert.equal(readPageOne({}, { keyword: 'x', city: 'y' }).room, null)
})

test('the score follows the owner\'s rules and says when page one is still unknown', () => {
  const home = { people: 150_000 }
  const area = { people: 400_000, over50: 4, towns: 20 }
  const early = scoreCity({ home, area, plan: 'several', interest: null })
  assert.deepEqual([early.score, early.final], [100, false])
  assert.equal(scoreCity({ home, area, plan: 'several', interest: 100, room: 0 }).score, 50)
  assert.equal(ruleFor('Pest control', 'LA')[0], 'skip')
  assert.equal(ruleFor('Sewer line', 'LA'), null)
  assert.deepEqual(nicheRules({ name: 'Mobile dog grooming', urgency: 'Emergency', scores: { partners: 2 } }).map(([, answer]) => answer), ['yes', 'yes', 'yes', 'no', 'unknown'])
})

test('research needs a sign-in, a real niche and SerpApi, and is saved', async () => {
  assert.equal((await call(research, '/api/campaign-research', look, { cookie: '' })).status, 401)
  assert.equal((await call(research, '/api/campaign-research', look, { origin: 'https://other.example' })).status, 403)
  assert.equal((await call(research, '/api/campaign-research', look)).status, 503)
  await connect()
  assert.equal((await call(research, '/api/campaign-research', { ...look, niche: 'rec' + '9'.repeat(14) })).status, 400)
  assert.equal(asked.length, 0)
  const { data } = await call(research, '/api/campaign-research', look)
  assert.deepEqual([data.research.states, data.research.ideas], [{ SC: 80 }, ['sewer line repair cost']])
  const check = await call(research, '/api/campaign-research', { ...look, action: 'check', city: 'Columbia', state: 'SC' })
  const saved = check.data.research.checks['Columbia, SC|sewer line repair']
  assert.deepEqual([asked.length, asked[2].q, asked[2].location, saved.questions], [3, 'sewer line repair Columbia', 'Columbia, South Carolina, United States', ['Who pays for a sewer line?']])
  const again = await call(research, `/api/campaign-research?niche=${ids.niche}&plan=1`)
  assert.deepEqual([again.data.left, Object.keys(again.data.research.checks).length, asked.length], [100, 1, 3])
  assert.equal((await call(research, '/api/campaign-research')).data.best[ids.niche][0].city, 'Columbia')
  assert.ok(!JSON.stringify(again.data).includes(KEY))
})

test('when one source is down the other still counts', async () => {
  await connect()
  broken = 'google_trends'
  const { status, data } = await call(research, '/api/campaign-research', look)
  assert.equal(status, 200)
  assert.match(data.research.warning, /interest by state is missing/)
  assert.equal(data.research.ideas.length, 1)
})

test('a rank check keeps page one and turns it into next steps', async () => {
  await connect()
  await call(rankings, '/api/rankings', { action: 'check', id: 'rec' + 'K'.repeat(14) })
  const [k] = (await call(rankings, '/api/rankings')).data.keywords
  assert.equal(k.seen.questions.length, 1)
  const steps = nextSteps(k).join(' ')
  assert.match(steps, /own page/)
  assert.match(steps, /Who pays for a sewer line/)
  assert.match(steps, /Reddit is on page 1/)
  assert.ok(opportunity({ ...k, position: 12 }) > opportunity(k))
  assert.deepEqual(nextSteps({ keyword: 'x', features: [], checked: '' }), [])
})

test('a niche researched by itself is remembered, and the bell shows it until it is opened', async () => {
  await connect()
  const job = (state, extra) => call(research, '/api/campaign-research', { action: 'job', niche: ids.niche, state, ...extra })
  assert.equal((await job('nope')).status, 400)
  assert.equal((await job('running')).data.jobs[ids.niche].state, 'running')
  const found = (await call(research, '/api/campaign-research', look)).data.research
  const [home, ...others] = firstCities(rankCities(all, { research: found, name: 'Sewer line' }))
  assert.deepEqual([home.state, new Set(others.map((city) => city.state)).size], ['SC', 4])
  assert.ok(citiesToCheck(rankCities(all, { research: found, name: 'Pest control' }), 400).every((city) => city.state !== 'LA'))
  await call(research, '/api/campaign-research', { ...look, action: 'check', city: home.city, state: home.state })
  const niche = { id: ids.niche, name: 'Sewer line' }
  const { jobs } = (await job('done')).data
  const notice = researchNotice(niche, jobs[ids.niche])
  assert.equal(notice.title, 'Research ready: Sewer line')
  assert.match(notice.body, new RegExp(`${home.city}, SC.*1 keyword idea`))
  assert.equal(notice.to, `/campaigns/${ids.niche}`)
  assert.match(researchNotice(niche, (await job('stopped', { problem: 'No searches left' })).data.jobs[ids.niche]).body, /^No searches left\./)
  assert.equal(researchNotice(niche, { state: 'running' }), null)
  assert.deepEqual((await job('seen')).data.jobs, {})
  assert.deepEqual((await call(research, '/api/campaign-research?jobs=1')).data.jobs, {})
})

test('new cities follow the same rules, and are never ones already checked', () => {
  const checks = { a: { city: 'Columbia', state: 'SC', keyword: 'x', room: 50 } }
  const rows = rankCities(all, { research: { states: {}, checks }, name: 'Pest control' })
  let seed = 7
  const random = () => (seed = seed * 16807 % 2147483647) / 2147483647
  const draws = Array.from({ length: 30 }, () => newCities(rows, 5, random))
  for (const homes of draws) {
    assert.equal(new Set(homes.map((home) => home.state)).size, 5)
    assert.ok(homes.every((home) => home.people >= 50_000 && home.people <= 500_000 && home.state !== 'LA' && home.city !== 'Columbia'))
  }
  assert.ok(new Set(draws.map((homes) => homes.map((home) => home.city).join())).size > 20)
  assert.equal(newCities(rows.filter((row) => row.home.state === 'SC'), 50).some((home) => home.city === 'Columbia'), false)
})

test('old checks keep their city and room, so a city is never drawn twice', async () => {
  await connect()
  const ask = (city) => call(research, '/api/campaign-research', { action: 'check', niche: ids.niche, keyword: 'history test', city, state: 'SC' })
  const names = Array.from({ length: 62 }, (_, index) => `Town ${String.fromCharCode(65 + Math.floor(index / 26), 65 + index % 26)}`)
  const old = names.slice(0, 60).map((city, index) => [`${city}, SC|history test`, { city, state: 'SC', keyword: 'history test', room: 50, at: new Date(index).toISOString() }])
  await writeResearch(ids.niche, { keyword: '', looked: '', states: {}, ideas: [], checks: Object.fromEntries(old) })
  await ask(names[60])
  const found = (await ask(names[61])).data.research
  assert.equal(Object.keys(found.checks).length, 60)
  const towns = new Set(bestOf(found).map((item) => item.city))
  assert.ok(names.every((town) => towns.has(town)))
  const ranked = rankCities(all, { research: { states: {}, checks: {}, past: [{ city: 'Columbia', state: 'SC', keyword: 'x', room: 50 }] }, name: 'Sewer line' })
  assert.equal(ranked.find((row) => row.home.city === 'Columbia' && row.home.state === 'SC').room, 50)
  const job = (await call(research, '/api/campaign-research', { action: 'job', niche: ids.niche, state: 'running', goal: 10 })).data.jobs[ids.niche]
  assert.equal(job.goal, 10)
})

test('a city is ranked by its best keyword, not its worst', () => {
  const check = (city, room) => ({ city, state: 'OH', keyword: `k${room}`, room })
  assert.deepEqual(bestOf({ checks: [check('A', 10), check('A', 100), check('B', 50), check('C', 60), check('D', 70)] }).map((item) => [item.city, item.room]), [['A', 100], ['D', 70], ['C', 60], ['B', 50]])
})

test('the searches left are shown without using one, and say when research can not run', async () => {
  const read = async () => (await call(research, '/api/campaign-research?credits=1')).data
  assert.deepEqual(await read(), { connected: false })
  await connect()
  assert.deepEqual([await read(), asked.length], [{ connected: true, left: 100, perMonth: 250 }, 0])
  const level = (left) => creditState({ connected: true, left, perMonth: 250 }).level
  assert.deepEqual([250, 24, 7, 6, 0].map(level), ['ok', 'low', 'low', 'out', 'out'])
  assert.deepEqual([creditState({ connected: false }).level, creditState({}).level, creditState({ connected: true, problem: 'x' }).level], ['out', 'none', 'none'])
})

test('the research line names what is running and what waits, in order', () => {
  const line = lineOf({ b: 'Checking page one in Dayton, OH (1 of 5)', a: 'Starting', c: 'Starting' }, [{ id: 'a', name: 'Mold' }, { id: 'b', name: 'Wells' }])
  assert.deepEqual(line.map(({ name, text }) => [name, text]), [['Wells', 'Checking page one in Dayton, OH (1 of 5)'], ['Mold', 'Next in line'], ['A niche', 'Number 2 in line']])
})

test('a stuck or stopped step ends, so the next niche can start', async () => {
  const never = new Promise(() => {})
  const control = new AbortController()
  assert.equal(await within(Promise.resolve(5), control.signal), 5)
  await assert.rejects(within(never, control.signal, 5), /no answer for too long/)
  const held = within(never, control.signal)
  control.abort()
  await assert.rejects(held, /You stopped it/)
  await assert.rejects(within(Promise.resolve(5), control.signal), /You stopped it/)
  await connect()
  const job = async (state, extra) => (await call(research, '/api/campaign-research', { action: 'job', niche: ids.niche, state, ...extra })).data.jobs[ids.niche]
  await job('running', { goal: 10 })
  assert.equal((await job('stopped', { problem: 'x' })).goal, 10)
  assert.equal((await job('done')).goal, undefined)
})
