import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import api from '../netlify/functions/checkin.js'
import dataApi from '../netlify/functions/airtable.js'
import { sessionCookie } from '../netlify/lib/session.js'
import { shape } from '../netlify/lib/shape.js'
import { linesFor } from '../src/lib/billing.js'
import { results, waitingOn } from '../src/lib/jobs.js'
import { base, fakeAirtable, ids } from './fixtures.js'

const KEY = 'k'.repeat(32)
const CALLER = '(701) 555-0111'
let fake
beforeEach(() => {
  Object.assign(process.env, { GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 's', ADMIN_GITHUB_USERS: 'boss', SESSION_SECRET: 'x'.repeat(32), AIRTABLE_TOKEN: 't', AIRTABLE_BASE_ID: 'app1' })
  delete process.env.CALLFIRE_LOGIN
  const tables = base()
  tables.Calls[0].fields['Call Time'] = new Date(Date.now() - 86_400_000).toISOString()
  tables.Partners[0].fields['Check-in Key'] = KEY
  tables['Phone Numbers'][0].fields['Given At'] = '2026-12-01T00:00:00.000Z'
  tables.Partners.push({ id: 'rec' + '9'.repeat(14), createdTime: '2026-12-20T18:00:00.000Z', fields: { Company: 'Other Co', 'Check-in Key': 'o'.repeat(32) } })
  fake = fakeAirtable(tables)
  globalThis.fetch = fake.handler
})
const ask = async (body, type = 'application/json') => {
  const res = await api(new Request('https://hq.example/api/checkin', { method: 'POST', headers: { 'content-type': type }, body: JSON.stringify(body) }))
  return { status: res.status, ...(await res.json()) }
}
const made = () => fake.tables.Opportunities.slice(4).map((r) => r.fields)

test('only the right link opens, and it shows only that partner', async () => {
  for (const key of ['', undefined, 'x', 'z'.repeat(32), { a: 1 }]) assert.equal((await ask({ key })).status, 404)
  assert.equal((await ask({ key: KEY }, 'text/plain')).status, 415)
  const out = await ask({ key: KEY })
  assert.deepEqual([out.company, out.waiting.map((w) => w.who)], ['North Plumbing', [CALLER]])
  assert.deepEqual(Object.keys(out).sort(), ['company', 'status', 'waiting'])
  assert.deepEqual((await ask({ key: 'o'.repeat(32) })).waiting, [])
  fake.tables.Partners[0].fields.Archived = true
  assert.equal((await ask({ key: KEY })).status, 404)
})

test('a finished job is saved once with the share from the deal, and can be billed', async () => {
  Object.assign(fake.tables.Agreements[0].fields, { Model: 'Commission', 'Start Date': '2026-12-01' })
  const [{ id }] = (await ask({ key: KEY })).waiting
  assert.equal((await ask({ key: KEY, answers: [{ id, said: 'won', total: '1850' }, { id: 'recSomeoneElses1', said: 'won', total: 5 }] })).saved, 1)
  const [job] = made()
  assert.deepEqual([job.Stage, job['Job Status'], job['Final Job Value'], job['Commission %'], job['Contact Phone'], job.Partner], ['Job Done', 'Done', 1850, 0.15, CALLER, [ids.partner]])
  assert.equal((await ask({ key: KEY, answers: [{ id, said: 'won', total: '1850' }] })).saved, 0)
  assert.equal(made().length, 1)
  const d = shape(fake.tables)
  assert.ok(d.notifications.some((n) => n.title === 'A partner checked in'))
  const p = d.partners[0]
  assert.ok(linesFor(p.deal, { jobs: d.jobs.filter((j) => j.partnerId === p.id), today: '2027-01-02' }).some((l) => l.amount === 277.5))
})

test('a job without a total is asked about again, a lost one is not', async () => {
  const [{ id }] = (await ask({ key: KEY })).waiting
  await ask({ key: KEY, answers: [{ id, said: 'won', total: '' }] })
  const again = (await ask({ key: KEY })).waiting
  assert.deepEqual(again.map((w) => w.job), [true])
  assert.deepEqual([results(shape(fake.tables), { id: ids.partner }).won, made()[0]['Job Status']], [1, 'In Progress'])
  await ask({ key: KEY, answers: [{ id: again[0].id, said: 'lost' }] })
  assert.deepEqual((await ask({ key: KEY })).waiting, [])
  assert.deepEqual([made().length, results(shape(fake.tables), { id: ids.partner }).rate], [1, 0])
})

test('the same answer sent twice at once is billed once', async () => {
  const [{ id }] = (await ask({ key: KEY })).waiting
  const answers = [{ id, said: 'won', total: 1000 }]
  await Promise.all([ask({ key: KEY, answers }), ask({ key: KEY, answers })])
  assert.equal(made().length, 2)
  const d = shape(fake.tables)
  assert.equal(d.jobs.filter((j) => j.total === 1000 && j.phone === CALLER).length, 1)
})

test('a number that moves to another partner does not take its callers along', async () => {
  const other = fake.tables.Partners[1].id
  const save = (partnerId) => dataApi(new Request('https://hq.example/api/data', { method: 'POST', headers: { cookie: sessionCookie({ id: 1, login: 'boss' }).split(';')[0], 'content-type': 'application/json' }, body: JSON.stringify({ action: 'assignNumber', id: ids.number, partnerId, status: 'Assigned - Paid' }) }))
  const given = () => fake.tables['Phone Numbers'][0].fields['Given At']
  await save(ids.partner)
  assert.equal(given(), '2026-12-01T00:00:00.000Z')
  await save(other)
  assert.deepEqual((await ask({ key: 'o'.repeat(32) })).waiting, [])
  assert.ok(shape(fake.tables).calls.every((c) => c.partnerId !== other))
  // HQ doesn't know since when: the partner's page stays empty.
  delete fake.tables['Phone Numbers'][0].fields['Given At']
  assert.deepEqual((await ask({ key: 'o'.repeat(32) })).waiting, [])
})

test('still talking saves nothing, and bad totals are refused', async () => {
  const [{ id }] = (await ask({ key: KEY })).waiting
  assert.equal((await ask({ key: KEY, answers: [{ id, said: 'open' }, null] })).saved, 0)
  for (const total of [-1, 'x', 9e9]) assert.equal((await ask({ key: KEY, answers: [{ id, said: 'won', total }] })).status, 400)
  assert.equal((await ask({ key: KEY, answers: Array(51).fill({}) })).status, 400)
  assert.equal(made().length, 0)
  assert.equal(waitingOn(shape(fake.tables), { id: ids.partner }, Date.now() + 90 * 86_400_000).length, 0)
})

test('HQ makes, replaces and switches off the link, and keeps the CRM', async () => {
  const save = async (body) => (await dataApi(new Request('https://hq.example/api/data', { method: 'POST', headers: { cookie: sessionCookie({ id: 1, login: 'boss' }).split(';')[0], 'content-type': 'application/json' }, body: JSON.stringify(body) }))).status
  const key = () => fake.tables.Partners[0].fields['Check-in Key']
  assert.equal(await save({ action: 'checkInLink', id: ids.partner, on: true }), 200)
  assert.match(key(), /^[\w-]{32}$/)
  assert.equal((await ask({ key: KEY })).status, 404)
  assert.equal((await ask({ key: key() })).status, 200)
  await save({ action: 'checkInLink', id: ids.partner, on: false })
  assert.equal(key(), null)
  assert.deepEqual([await save({ action: 'saveCrm', id: ids.partner, crm: 'Jobber' }), await save({ action: 'saveCrm', id: ids.partner, crm: 'toString' })], [200, 400])
  assert.equal(shape(fake.tables).partners[0].crm, 'Jobber')
})
