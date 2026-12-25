import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import api from '../netlify/functions/airtable.js'
import { sessionCookie } from '../netlify/lib/session.js'
import { shape } from '../netlify/lib/shape.js'
import { fromCsv } from '../src/lib/partners.js'
import { choose, servicesOf, sortOut, tradesOf } from '../src/lib/services.js'
import { fakeAirtable, ids } from './fixtures.js'

const niches = [
  ['Water Heater', 'Plumbing', 'Home Services'], ['Sewer Line Repair', 'Plumbing', 'Home Services'], ['Cabinet Repair', 'Cabinets', 'Construction'],
  ['Asphalt Paving', 'Asphalt / Paving', 'Construction'], ['Roadside Assistance', 'Towing / Roadside', 'Automotive'],
].map(([name, category, industry], i) => ({ id: `n${i}`, name, category, industry }))
const none = { industry: '', trade: '', service: '' }

let air
beforeEach(() => {
  Object.assign(process.env, { GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 's', ADMIN_GITHUB_USERS: 'boss', SESSION_SECRET: 'x'.repeat(32), AIRTABLE_TOKEN: 't', AIRTABLE_BASE_ID: 'b' })
  air = fakeAirtable()
  globalThis.fetch = air.handler
})
const send = (body) => api(new Request('https://hq.example/api/data', { method: 'POST', headers: { cookie: sessionCookie({ id: 1, login: 'boss' }).split(';')[0], 'content-type': 'application/json' }, body: JSON.stringify(body) }))

test('each menu narrows the next', () => {
  assert.deepEqual(tradesOf(niches, 'Construction'), ['Asphalt / Paving', 'Cabinets'])
  assert.deepEqual(servicesOf(niches, { trade: 'Plumbing' }).map((n) => n.name), ['Sewer Line Repair', 'Water Heater'])
})

test('a lower label fills in its parents, and a new parent clears what no longer fits', () => {
  const heater = { industry: 'Home Services', trade: 'Plumbing', service: 'Water Heater' }
  assert.deepEqual(choose(niches, none, { service: 'Water Heater' }), heater)
  assert.deepEqual(choose(niches, none, { trade: 'Plumbing' }), { ...heater, service: '' })
  assert.deepEqual(choose(niches, heater, { industry: 'Construction' }), { ...none, industry: 'Construction' })
  assert.deepEqual(choose(niches, heater, { service: '' }), { ...heater, service: '' })
  assert.deepEqual(choose(niches, heater, { trade: '' }), { ...none, industry: 'Home Services' })
  assert.deepEqual(choose(niches, heater, { industry: '' }), none)
})

test('imported words find their labels, and unknown words are kept', () => {
  const at = (...words) => { const x = sortOut(niches, words); return [x.industry, x.trade, x.services[0]] }
  assert.deepEqual(at('water heater'), ['Home Services', 'Plumbing', 'Water Heater'])
  assert.deepEqual(at('Plumber'), ['Home Services', 'Plumbing', undefined])
  assert.deepEqual(at('Construction Leads'), ['Construction', '', undefined])
  assert.deepEqual(at('Dog grooming'), ['', '', undefined])
  const [row] = fromCsv([{ Business: 'Paws', Industry: 'Dog grooming', Notes: 'Nice' }], 'Prospect', niches)
  assert.deepEqual([row.industry, row.notes], ['', 'Nice\nListed as: Dog grooming'])
})

test('a business keeps its industry, trade and services', async () => {
  const biz = { action: 'savePartner', company: 'Flow Co', stage: 'Prospect', industry: 'Home Services', trade: 'Plumbing', serviceIds: [ids.niche] }
  assert.equal((await send(biz)).status, 200)
  const p = shape(air.tables).partners.at(-1)
  assert.deepEqual([p.industry, p.trade, p.services], ['Home Services', 'Plumbing', ['Water Heater']])
})

test('a service that is not listed is added once, in the spelling already used', async () => {
  const fresh = { industry: 'home services', trade: 'plumbing', name: 'Drain Cleaning' }
  const before = air.tables.Niches.length
  assert.equal((await send({ action: 'addArea', fresh, place: 'Clovis, CA' })).status, 200)
  assert.equal((await send({ action: 'savePartner', company: 'Flow Co', stage: 'Prospect', fresh })).status, 200)
  assert.equal(air.tables.Niches.length, before + 1)
  const p = shape(air.tables).partners.at(-1)
  assert.deepEqual([p.industry, p.trade, p.services], ['Home Services', 'Plumbing', ['Drain Cleaning']])
  assert.equal((await send({ action: 'addArea', fresh: { name: 'x' }, place: 'Clovis, CA' })).status, 400)
})
