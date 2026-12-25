import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import api from '../netlify/functions/airtable.js'
import { sessionCookie } from '../netlify/lib/session.js'
import { shape } from '../netlify/lib/shape.js'
import { NO_FILTERS, calendarLink, fromCsv, letter, onlyNew, pick } from '../src/lib/partners.js'
import { running, toPitch } from '../src/lib/outreach.js'
import { base, fakeAirtable, ids } from './fixtures.js'

let air
beforeEach(() => {
  Object.assign(process.env, { GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 's', ADMIN_GITHUB_USERS: 'boss', SESSION_SECRET: 'x'.repeat(32), AIRTABLE_TOKEN: 't', AIRTABLE_BASE_ID: 'b' })
  air = fakeAirtable()
  globalThis.fetch = air.handler
})
const send = (body, cookie = sessionCookie({ id: 1, login: 'boss' }).split(';')[0]) => api(new Request('https://hq.example/api/data', { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify(body) }))
const ok = async (body) => { const r = await send(body); assert.equal(r.status, 200, await r.clone().text()) }
const tow = { action: 'savePartner', company: 'Valley Towing', contact: 'Sam Lee', phone: '5595550188', email: 'sam@example.com', industry: 'Roadside Assistance', city: 'Fresno, CA', value: 700, stage: 'In Conversation', source: 'Referral', notes: 'Two trucks', siteId: ids.site }

test('a partner can be added and edited', async () => {
  await ok(tow)
  let p = shape(air.tables).partners.at(-1)
  assert.deepEqual([p.company, p.phone, p.industry, p.city, p.value, p.stage, p.site, p.archived], ['Valley Towing', '(559) 555-0188', 'Roadside Assistance', 'Fresno, CA', 700, 'In Conversation', 'Appliance Heros', false])
  const { siteId, ...rest } = tow
  await ok({ ...rest, id: p.id, value: 900 })
  p = shape(air.tables).partners.at(-1)
  assert.deepEqual([p.value, p.site], [900, 'Appliance Heros'])
  for (const bad of [{ company: '' }, { email: 'sam' }, { phone: '12' }, { stage: 'Nope' }, { siteId: 'x' }, { id: 'x' }]) assert.equal((await send({ ...tow, ...bad })).status, 400)
  assert.equal((await send(tow, '')).status, 401)
})

test('moving to Paying ends the free trial for that partner only', async () => {
  const other = { id: 'rec' + '8'.repeat(14), createdTime: '2026-12-20T00:00:00.000Z', fields: { Territory: 'Other', Stage: 'Live - Free Trial', 'Current Partner': ['rec' + '7'.repeat(14)] } }
  air.tables.Territories.push(other)
  await ok({ action: 'movePartners', ids: [ids.partner], stage: 'Negotiating' })
  assert.equal(air.tables.Territories[0].fields.Stage, 'Live - Free Trial')
  await ok({ action: 'movePartners', ids: [ids.partner], stage: 'Paying' })
  assert.deepEqual([air.tables.Territories[0].fields.Stage, air.tables['Phone Numbers'][0].fields.Status, other.fields.Stage], ['Live - Paid', 'Assigned - Paid', 'Live - Free Trial'])
  assert.equal(running(shape(air.tables)).length + toPitch(shape(air.tables)).length, 0)
})

test('bulk changes go out ten at a time and refuse anything odd', async () => {
  const rows = Array.from({ length: 25 }, (_, i) => ({ company: `Biz ${i}`, stage: 'Prospect' }))
  await ok({ action: 'addPartners', rows })
  const all = air.tables.Partners.slice(1).map((r) => r.id)
  assert.equal(new Set(all).size, 25)
  await ok({ action: 'archivePartners', ids: all, archived: true })
  assert.equal(shape(air.tables).partners.filter((p) => p.archived).length, 25)
  assert.deepEqual(air.writes.filter((w) => w.method === 'PATCH').map((w) => w.records.length), [10, 10, 5])
  await ok({ action: 'deletePartners', ids: all })
  assert.deepEqual(air.tables.Partners.map((r) => r.id), [ids.partner])
  for (const bad of [[], 'x', ['x'], Array(101).fill(ids.partner)]) assert.equal((await send({ action: 'deletePartners', ids: bad })).status, 400)
})

test('messages and meetings land in the history, and a meeting today rings the bell', async () => {
  const at = new Date(Date.UTC(2026, 11, 26, 1))
  await ok({ action: 'logPartner', id: ids.partner, type: 'Meeting', what: 'Go over price', date: at.toISOString(), stage: 'Appointment' })
  await ok({ action: 'logPartner', id: ids.partner, type: 'Note', what: 'Likes texts' })
  const d = shape(air.tables, new Date(Date.UTC(2026, 11, 25, 20)))
  assert.deepEqual([d.partners[0].stage, d.activity.filter((a) => a.partnerId === ids.partner).length, d.outreach.length], ['Appointment', 2, 0])
  assert.deepEqual([d.notifications[0].title, d.notifications[0].body, d.notifications[0].to], ['Meeting today', 'North Plumbing, 5:00 PM', `/partners/${ids.partner}`])
  assert.equal((await send({ action: 'logPartner', id: ids.partner, type: 'Meeting', what: 'x', date: 'soon' })).status, 400)
})

test('cities to look at can be added, and only unused ones removed', async () => {
  const area = { action: 'addArea', service: ids.niche, place: 'North Fresno, CA', target: 2000 }
  await ok(area)
  const t = shape(air.tables).territories.at(-1)
  assert.deepEqual([t.name, t.niche, t.place, t.target, t.stage], ['Water Heater - North Fresno, CA', 'Water Heater', 'North Fresno, CA', 2000, 'Research'])
  assert.equal((await send(area)).status, 400)
  assert.equal((await send({ action: 'deleteArea', id: ids.terr })).status, 400)
  await ok({ action: 'deleteArea', id: t.id })
  assert.equal(air.tables.Territories.length, 1)
})

test('a GoHighLevel style file is understood and repeats are left out', () => {
  const rows = fromCsv([
    { 'Opportunity Name': 'Ace Masonry', 'Contact Name': 'Al', phone: '+15595550101', 'Lead Value': '$1,200.00', stage: 'Ballpark Sent', City: 'Clovis', State: 'CA' },
    { 'Opportunity Name': 'Ace Masonry', phone: '(559) 555-0101' },
    { 'Opportunity Name': '', 'Contact Name': '' },
    { 'Business Name': 'North Plumbing' },
  ], 'Prospect')
  assert.deepEqual([rows.length, rows[0].value, rows[0].stage, rows[0].city, rows[1].stage], [3, 1200, 'Ballpark Sent', 'Clovis, CA', 'Prospect'])
  assert.deepEqual(onlyNew(rows, shape(base()).partners).map((r) => r.company), ['Ace Masonry'])
})

test('filters, letters and calendar links', () => {
  const [p] = shape(base()).partners
  const list = [{ ...p, industry: 'Home Services', trade: 'Plumbing', services: ['Water Heater'], value: 5 }, { ...p, id: 'b', company: 'Zed', industry: 'home services', trade: 'Plumbing', services: ['Sewer Line'], value: 9 }, { ...p, id: 'c', archived: true }]
  assert.deepEqual(pick(list, { ...NO_FILTERS, trade: 'Plumbing' }, 'value').map((x) => x.value), [9, 5])
  assert.deepEqual(pick(list, { ...NO_FILTERS, trade: 'Plumbing', service: 'Water Heater' }, 'value').map((x) => x.value), [5])
  assert.equal(pick(list, { ...NO_FILTERS, archived: true })[0].id, 'c')
  assert.match(letter({ ...p, contact: 'Nora Berg', value: 900 }, 'ballpark', 'Jay').body, /^Hi Nora,[\s\S]*about \$900 a month[\s\S]*Thanks,\nJay$/)
  assert.equal(new URL(calendarLink({ title: 'x', start: '2026-12-26T18:00:00Z', minutes: 30 })).searchParams.get('dates'), '20261226T180000Z/20261226T183000Z')
})
