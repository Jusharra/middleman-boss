import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import api from '../netlify/functions/airtable.js'
import { sessionCookie } from '../netlify/lib/session.js'
import { shape } from '../netlify/lib/shape.js'
import { byAccount, onGoogle } from '../src/lib/listings.js'
import { base, fakeAirtable, ids } from './fixtures.js'

const now = new Date('2026-12-25T08:00:00Z')

let fake
beforeEach(() => {
  Object.assign(process.env, { GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 's', ADMIN_GITHUB_USERS: 'boss', SESSION_SECRET: 'x'.repeat(32), AIRTABLE_TOKEN: 't', AIRTABLE_BASE_ID: 'app1' })
  fake = fakeAirtable()
  globalThis.fetch = fake.handler
})

const ask = (body, headers = {}) => api(new Request('https://hq.example/api/data', {
  method: body ? 'POST' : 'GET',
  headers: { cookie: sessionCookie({ id: 1, login: 'boss' }).split(';')[0], 'content-type': 'application/json', ...headers },
  body: body && JSON.stringify(body),
}))

test('links between tables are followed', () => {
  const d = shape(base(), now)
  assert.equal(d.territories[0].place, 'Fargo ND')
  assert.equal(d.territories[0].partner, 'North Plumbing')
  assert.deepEqual([d.websites[0].repo, d.websites[0].cities], ['Jusharra/applianceheros', 1])
  assert.deepEqual([d.calls[0].status, d.calls[1].status, d.calls[1].site, d.calls[1].tracking], ['Missed', 'Answered', 'Appliance Heros', '(701) 555-0199'])
  assert.equal(d.numbers[0].calls, 2)
})

test('each call shows its campaign', () => {
  const campaigns = (edit) => {
    const b = base()
    edit(b)
    const d = shape(b, now)
    return [d.calls[0].campaign, d.numbers[0].campaign]
  }
  const site = 'rec00000000000099'
  const linkTwo = (b) => b.Niches.push(...['Tire Repair', 'Roadside', 'Towing'].map((name, i) => ({ id: `n${i}`, fields: { Niche: name, Site: [site], ...(i === 2 && { Status: 'Dropped' }) } })))
  const noArea = (b) => b.Calls.forEach((c) => delete c.fields.Territory)
  assert.deepEqual(campaigns(() => {}), ['Water Heater', 'Water Heater'])
  // The number moved to another website: new calls follow the website, calls saved with an area keep theirs.
  const moved = (b) => { linkTwo(b); b['Phone Numbers'][0].fields.Site = [site] }
  assert.deepEqual(campaigns(moved), ['Water Heater', 'Tire Repair / Roadside'])
  assert.deepEqual(campaigns((b) => { moved(b); noArea(b) }), ['Tire Repair / Roadside', 'Tire Repair / Roadside'])
  // Nothing linked: blank, not a guess.
  assert.deepEqual(campaigns((b) => { noArea(b); delete b['Phone Numbers'][0].fields.Territory }), ['', ''])
})

test('money adds up', () => {
  const d = shape(base(), now)
  const [p] = d.partners
  assert.deepEqual([p.jobs, p.jobValue, p.commissionPct, p.unpaid, p.paid, p.calls], [2, 3000, 15, 300, 150, 1])
  assert.deepEqual(d.revenueSeries.map((x) => [x.m, x.v]), [['Jul', 0], ['Aug', 0], ['Sep', 0], ['Oct', 0], ['Nov', 75], ['Dec', 150]])
})

test('partner deals stay out of clients, and repeat customers are one client', () => {
  const d = shape(base(), now)
  assert.deepEqual(d.clients.map((c) => [c.name, c.jobs.length, c.stage, c.follow]), [['Ann', 1, 'New Lead', ''], ['Bob', 2, 'Job Done', 'Repeat customer']])
  assert.deepEqual([d.clients[0].spent, d.clients[1].spent, d.clients[1].last], [0, 3000, '2026-12-18'])
})

test('alerts come from real records', () => {
  assert.deepEqual(shape(base(), now).notifications.map((n) => n.title), ['Free leads used up', 'Email needs your reply', 'Commission unpaid', 'New client', 'Call Ann back'])
})

test('an empty base gives empty pages, not a crash', () => {
  const empty = Object.fromEntries(Object.keys(base()).map((t) => [t, []]))
  const d = shape(empty, now)
  assert.equal(d.clients.length + d.partners.length + d.calls.length + d.notifications.length, 0)
})

test('reading and writing need a sign-in', async () => {
  assert.equal((await ask(null, { cookie: '' })).status, 401)
  assert.equal((await ask({ action: 'moveLead', id: ids.lead, stage: 'Booked' }, { cookie: '' })).status, 401)
  assert.equal(fake.writes.length, 0)
})

test('moving a lead writes only its stage', async () => {
  assert.equal((await ask({ action: 'moveLead', id: ids.lead, stage: 'Booked' })).status, 200)
  assert.deepEqual(fake.writes, [{ method: 'PATCH', table: 'Opportunities', records: [{ id: ids.lead, fields: { Stage: 'Booked' } }] }])
})

test('bad changes are refused before Airtable sees them', async () => {
  for (const body of [{ action: 'moveLead', id: ids.lead, stage: 'Nope' }, { action: 'moveLead', id: '../x', stage: 'Booked' }, { action: 'constructor' }, { action: 'addLeads', rows: [] }, { action: 'addLeads', rows: Array(201).fill({}) }]) {
    assert.equal((await ask(body)).status, 400)
  }
  assert.equal((await ask({ action: 'moveLead', id: ids.lead, stage: 'Booked' }, { 'content-type': 'text/plain' })).status, 415)
  assert.equal(fake.writes.length, 0)
})

test('an import is saved in batches of ten and its city survives', async () => {
  assert.equal((await ask({ action: 'addLeads', rows: Array.from({ length: 12 }, (_, i) => ({ name: 'P' + i, city: 'Bend OR', value: 90 })) })).status, 200)
  assert.deepEqual(fake.writes.map((w) => w.records.length), [10, 2])
  assert.equal(shape(fake.tables, now).clients.find((l) => l.name === 'P3').city, 'Bend OR')
})

test('adding a website, inside and outside the 10', async () => {
  const add = (x) => ask({ action: 'saveSite', name: 'Lux', url: 'lux.com/', status: 'Live', counts: false, ...x })
  assert.equal((await add()).status, 200)
  assert.deepEqual(fake.writes[0].records[0].fields, { 'Site Name': 'Lux', 'Custom Domain': 'https://lux.com', 'GitHub Repo': null, Status: 'Live', Notes: '', 'Outside The 10': true })
  assert.equal((await add({ name: 'Two', url: 'two.netlify.app', counts: true, repo: 'github.com/a/two' })).status, 200)
  assert.equal(fake.writes[1].records[0].fields['Netlify URL'], 'https://two.netlify.app')
  assert.deepEqual(shape(fake.tables, now).websites.map((w) => w.counts), [true, false, true])
  for (const bad of [{}, { name: 'New' }, { name: ' ' }, { name: 'X', url: 'javascript:alert(1)' }, { name: 'X', url: 'nope' }, { name: 'X', url: 'x.com', status: 'Nope' }, { name: 'X', url: 'x.com', status: 'Not set' }, { name: 'X', url: 'x.com', repo: 'a b' }]) {
    assert.equal((await add(bad)).status, 400)
  }
  assert.equal(fake.writes.length, 2)
})

test('editing a website', async () => {
  const site = fake.tables.Sites[0].fields
  Object.assign(site, { 'Custom Domain': 'https://hero.com', 'Netlify URL': 'https://hero.netlify.app' })
  const edit = (x) => ask({ action: 'saveSite', id: ids.site, name: 'Heros', url: 'https://hero.com', status: 'Live', counts: true, ...x })
  assert.equal((await edit({ note: 'Hi' })).status, 200)
  assert.deepEqual([site['Site Name'], site.Status, site.Notes, site['Custom Domain'], site['Netlify URL']], ['Heros', 'Live', 'Hi', 'https://hero.com', 'https://hero.netlify.app'])
  await edit({ url: 'new.com', status: 'Not set' })
  assert.deepEqual([site['Custom Domain'], site['Netlify URL'], site.Status], ['https://new.com', 'https://hero.netlify.app', 'Live'])
  await edit({ url: 'other.netlify.app' })
  assert.equal(shape(fake.tables, now).websites[0].url, 'https://other.netlify.app')
  await edit({ url: '' })
  assert.equal(shape(fake.tables, now).websites[0].url, '')
  assert.equal((await edit({ id: ids.lead })).status, 400)
})

test('deleting a website removes only that one', async () => {
  assert.equal((await ask({ action: 'deleteSite', id: 'x' })).status, 400)
  assert.equal((await ask({ action: 'deleteSite', id: ids.site })).status, 200)
  assert.deepEqual(fake.writes, [{ method: 'DELETE', table: 'Sites', id: ids.site }])
  assert.equal(shape(fake.tables, now).territories[0].site, '')
})

test('assigning and clearing a number', async () => {
  await ask({ action: 'assignNumber', id: ids.number, partnerId: '', forwardTo: '', whisper: '', status: 'Assigned - Trial' })
  assert.deepEqual(fake.writes[0].records[0].fields, { Partner: [], 'Forwards To': '', 'Whisper Message': '', Status: 'Available', 'Given At': null })
  await ask({ action: 'assignNumber', id: ids.number, partnerId: ids.partner, forwardTo: '(701) 555-0123', whisper: 'Hi', status: 'Available' })
  assert.equal(fake.writes[1].records[0].fields.Status, 'Assigned - Trial')
  assert.ok(Date.parse(fake.writes[1].records[0].fields['Given At']))
})

test('a CallFire number gets one Airtable record, and its own website wins over the territory', async () => {
  const give = (number) => ask({ action: 'assignNumber', number, siteId: ids.site, partnerId: '', status: 'In CallFire' })
  await give('(559) 555-0110')
  await give('5595550110')
  assert.deepEqual(fake.writes.map((w) => w.method), ['POST', 'PATCH'])
  assert.deepEqual(fake.writes[0].records[0].fields, { 'Tracking Number': '(559) 555-0110', Provider: 'CallFire', Partner: [], Status: 'Available', Site: [ids.site] })
  assert.equal(shape(fake.tables, now).numbers.find((n) => n.number === '(559) 555-0110').site, 'Appliance Heros')
  assert.equal((await give('123')).status, 400)
  assert.equal((await ask({ action: 'assignNumber', number: '5595550110', siteId: 'x', partnerId: '' })).status, 400)
})

test('a refused token is explained, and no token means not connected', async () => {
  globalThis.fetch = async () => Response.json({}, { status: 403 })
  const res = await ask()
  assert.equal(res.status, 502)
  assert.match((await res.json()).error, /refused the token/)
  delete process.env.AIRTABLE_TOKEN
  assert.equal((await ask()).status, 501)
})

test('Google listings: add, edit, group by account and remove', async () => {
  const save = (x) => ask({ action: 'saveListing', name: 'Tire Pros', url: '', account: '', status: 'Pending', note: '', ...x })
  assert.equal((await save()).status, 200)
  assert.deepEqual(fake.writes[0].records[0].fields, { 'Listing Name': 'Tire Pros', 'Listing URL': null, 'Google Account': '', Notes: '', Verification: 'Pending' })
  const groups = byAccount(shape(fake.tables, now).listings)
  assert.deepEqual(groups.map((g) => [g.account, g.listings[0].name]), [['me@example.com', 'Roadside Pros'], ['', 'Tire Pros']])
  assert.deepEqual(groups.map((g) => onGoogle(g.listings[0])), ['https://maps.app.goo.gl/abc', 'https://www.google.com/maps/search/?api=1&query=Tire%20Pros'])

  assert.equal((await save({ id: ids.listing, name: 'Roadside Pros 2', url: 'maps.app.goo.gl/new', status: 'Not set' })).status, 200)
  const kept = shape(fake.tables, now).listings[0]
  assert.deepEqual([kept.name, kept.url, kept.status], ['Roadside Pros 2', 'https://maps.app.goo.gl/new', 'Verified'])
  for (const bad of [{ name: ' ' }, { url: 'javascript:alert(1)' }, { status: 'Nope' }, { status: 'Not set' }, { id: 'x' }]) assert.equal((await save(bad)).status, 400)

  assert.equal((await ask({ action: 'deleteListing', id: 'x' })).status, 400)
  assert.equal((await ask({ action: 'deleteListing', id: ids.listing })).status, 200)
  assert.deepEqual(shape(fake.tables, now).listings.map((l) => l.name), ['Tire Pros'])
})
