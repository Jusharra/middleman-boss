import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import api from '../netlify/functions/airtable.js'
import { sessionCookie } from '../netlify/lib/session.js'
import { shape } from '../netlify/lib/shape.js'
import { CRITERIA, lineup, nichesFromCsv, scoreOf, searchWords, sortNiches, ticketOf } from '../src/lib/niches.js'
import { fakeAirtable, ids } from './fixtures.js'

let air
beforeEach(() => {
  Object.assign(process.env, { GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 's', ADMIN_GITHUB_USERS: 'boss', SESSION_SECRET: 'x'.repeat(32), AIRTABLE_TOKEN: 't', AIRTABLE_BASE_ID: 'b' })
  air = fakeAirtable()
  globalThis.fetch = air.handler
})
const send = (body) => api(new Request('https://hq.example/api/data', { method: 'POST', headers: { cookie: sessionCookie({ id: 1, login: 'boss' }).split(';')[0], 'content-type': 'application/json' }, body: JSON.stringify(body) }))
const all = (v, rest) => ({ ...Object.fromEntries(CRITERIA.map(([k]) => [k, v])), ...rest })
const pest = { action: 'saveNiche', name: 'Pest Control', industry: 'home services', category: 'Pest Control', status: 'Researching' }

test('a score needs all seven answers, and risky rules hold it down', () => {
  assert.equal(scoreOf({ scores: all(4) }), 4)
  assert.equal(scoreOf({ scores: all(4, { solo: 0 }) }), null)
  assert.equal(scoreOf({ scores: all(1, { calls: 5, rules: 3 }) }), 2)
  assert.equal(scoreOf({ scores: all(5, { rules: 1 }) }), 2)
  const list = [{ name: 'B', scores: all(0) }, { name: 'C', scores: all(3) }, { name: 'A', scores: all(0) }]
  assert.deepEqual(sortNiches(list, 'score').map((n) => n.name), ['C', 'A', 'B'])
})

test('the 10 places hold counted websites, then picked niches that need one', () => {
  const sites = [{ id: 'a', name: 'A', counts: true }, { id: 'b', name: 'B', counts: false }]
  const niches = [{ id: '1', name: 'Has site', status: 'Active', siteId: 'a' }, { id: '2', name: 'Site outside', status: 'Active', siteId: 'b' }, { id: '3', name: 'No site', status: 'Active', siteId: '' }, { id: '4', name: 'Thinking', status: 'Not set', siteId: '' }]
  const plan = lineup(niches, sites, 10)
  assert.deepEqual([plan.slots.map((s) => s.name), plan.sites, plan.waiting, plan.open, plan.over], [['A', 'Site outside', 'No site'], 1, 2, 7, 0])
  assert.equal(lineup(niches, sites, 2).over, 1)
})

test('a niche is saved with its scores and website, in the spelling already used', async () => {
  assert.equal((await send({ ...pest, ticket: '250', urgency: 'Urgent', siteId: ids.site, note: 'Saw a truck', scores: { calls: 4, need: 9 } })).status, 200)
  const n = shape(air.tables).niches.at(-1)
  assert.deepEqual([n.name, n.industry, n.ticket, n.siteId, n.note, n.scores.calls, n.scores.need], ['Pest Control', 'Home Services', 250, ids.site, 'Saw a truck', 4, 0])
})

test('editing keeps one row, and a repeat or half-filled niche is refused', async () => {
  const before = air.tables.Niches.length
  assert.equal((await send({ ...pest, id: ids.niche, name: 'Water Heater Repair', category: 'Plumbing', status: 'Active' })).status, 200)
  assert.equal(air.tables.Niches.length, before)
  assert.equal(air.tables.Niches[0].fields.Niche, 'Water Heater Repair')
  for (const bad of [{ name: 'porta potty' }, { category: '' }, { status: 'Nope' }, { id: 'recAAAAAAAAAAAAAA' }, { siteId: 'x' }]) assert.equal((await send({ ...pest, ...bad })).status, 400)
  assert.equal(air.tables.Niches.length, before)
})

test('a niche can be moved, and deleted only when nothing uses it', async () => {
  const spare = air.tables.Niches[1].id
  assert.equal((await send({ action: 'moveNiche', id: spare, status: 'Dropped' })).status, 200)
  assert.equal(shape(air.tables).niches[1].status, 'Dropped')
  assert.equal((await send({ action: 'deleteNiche', id: ids.niche })).status, 400)
  assert.equal((await send({ action: 'deleteNiche', id: spare })).status, 200)
  assert.deepEqual(air.tables.Niches.map((r) => r.id), [ids.niche])
})

test('a spreadsheet of niches comes in as drafts, and repeats are left out', async () => {
  const sheet = [
    { '#': '1', Niche: 'Concrete Leveling (Mudjacking)', Industry: 'home services', 'Trade / Category': 'Plumbing Trade', 'Typical Ticket': '$1,500 – $6,000+', 'Why It Hits the Sweet Spot': 'Few sites' },
    { Niche: 'porta potty' }, { Niche: 'Concrete leveling (mudjacking)' }, { Niche: '' },
    { Niche: 'Cleanouts', 'Trade / Category': 'Hauling (not a licensed trade)', Note: 'Urgent' },
  ]
  const { rows, skipped } = nichesFromCsv(sheet, shape(air.tables).niches)
  assert.deepEqual(skipped, ['porta potty', 'Concrete leveling (mudjacking)'])
  assert.deepEqual(rows[1], { name: 'Cleanouts', industry: '', category: 'Hauling', typical: '', ticket: 0, note: 'Urgent\nTrade: not a licensed trade.' })
  assert.equal((await send({ action: 'importNiches', rows })).status, 200)
  const [one, two] = shape(air.tables).niches.slice(-2)
  assert.deepEqual([one.name, one.industry, one.category, one.typical, one.ticket, one.note, one.status], ['Concrete Leveling (Mudjacking)', 'Home Services', 'Plumbing', '$1,500 – $6,000+', 3750, 'Few sites', 'Researching'])
  assert.equal(two.name, 'Cleanouts')
  assert.equal((await send({ action: 'importNiches', rows })).status, 400)
  for (const bad of [[], 'x', Array(201).fill({ name: 'a' })]) assert.equal((await send({ action: 'importNiches', rows: bad })).status, 400)
})

test('ticket ranges and search words', () => {
  assert.deepEqual(['$400 – $10,000+', '$700 – $2,000+ / event', '$1.5k', 'varies', ''].map(ticketOf), [5200, 1350, 1500, 0, 0])
  assert.deepEqual(['Concrete Leveling (Polyfoam / Mudjacking)', 'Biohazard / Trauma Cleanup', 'Mold Remediation', 'Estate Cleanouts / Hoarding Junk Removal'].map(searchWords), ['Concrete Leveling', 'Trauma Cleanup', 'Mold Remediation', 'Estate Cleanouts'])
})
