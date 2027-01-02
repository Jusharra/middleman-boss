import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import api from '../netlify/functions/billing.js'
import dataApi from '../netlify/functions/airtable.js'
import { checkInvoices } from '../netlify/lib/billing.js'
import { sessionCookie } from '../netlify/lib/session.js'
import { shape } from '../netlify/lib/shape.js'
import { NEW_DEAL, fees, linesFor, months, openLines, sortCalls, sum } from '../src/lib/billing.js'
import * as mock from '../src/data/mock.js'
import { base, fakeAirtable, ids } from './fixtures.js'

const KEY = 'rk_live_abcdefghij12345'
const REF = 'ref-1234567890abcdef'

// Answers like api.stripe.com, for the few calls HQ makes.
function fakeStripe() {
  const calls = []
  const invoices = {}
  const customers = {}
  const fail = {}
  const no = (status, code, message = 'No') => Response.json({ error: { code, message, type: 'invalid_request_error' } }, { status })
  const handler = (url, { method, headers, body }) => {
    const path = url.pathname.replace('/v1', '')
    const form = new URLSearchParams(body)
    calls.push({ method, path, form, key: headers.Authorization, once: headers['Idempotency-Key'] })
    const [, kind, id, act] = path.split('/')
    if (fail[act || method + kind]) return fail[act || method + kind](invoices[id], no)
    if (kind === 'customers') {
      if (!id) return Response.json(method === 'GET' ? { data: [] } : (customers.cus_1 = { id: 'cus_1' }))
      return customers[id] ? Response.json(customers[id]) : no(404, 'resource_missing')
    }
    if (!id) return Response.json(method === 'GET' ? { data: [] } : (invoices[`in_${Object.keys(invoices).length + 1}`] = { id: `in_${Object.keys(invoices).length + 1}`, status: 'draft' }))
    const i = invoices[id]
    if (!i) return no(404, 'resource_missing')
    if (method === 'DELETE') delete invoices[id]
    if (act === 'send') Object.assign(i, { status: 'open', number: 'A-0001', hosted_invoice_url: 'https://invoice.stripe.com/i/x' })
    if (act === 'pay') i.status = 'paid'
    if (act === 'void') i.status = 'void'
    return Response.json(i)
  }
  return { handler, calls, invoices, customers, fail }
}

let fake, stripe
beforeEach(() => {
  Object.assign(process.env, { GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 's', ADMIN_GITHUB_USERS: 'boss', SESSION_SECRET: 'x'.repeat(32), AIRTABLE_TOKEN: 't', AIRTABLE_BASE_ID: 'app1' })
  fake = fakeAirtable({ ...base(), Connections: [] })
  stripe = fakeStripe()
  globalThis.fetch = (input, options) => (String(input).includes('api.stripe.com') ? stripe.handler(new URL(input), options) : fake.handler(input, options))
  console.error = () => {}
})
const cookie = () => sessionCookie({ id: 1, login: 'boss' }).split(';')[0]
const post = (fn, path) => async (body, headers = {}) => {
  const res = await fn(new Request(`https://hq.example${path}`, { method: body ? 'POST' : 'GET', headers: { cookie: cookie(), 'content-type': 'application/json', ...headers }, body: body && JSON.stringify(body) }))
  return { status: res.status, ...(await res.json()) }
}
const ask = post(api, '/api/billing')
const save = post(dataApi, '/api/data')
const invoice = (more) => ({ action: 'send', partnerId: ids.partner, email: 'pat@north.example', lines: [{ key: ids.job, what: 'Replacement', note: '15% of $2,000.00', amount: 300 }, { key: 'flat-2026-12-01', what: 'Monthly fee', amount: 99.99 }], due: 7, note: 'Thanks', ref: REF, ...more })
const ledger = () => fake.tables['Revenue Ledger'].filter((r) => r.fields['Stripe Invoice'])
const connect = () => ask({ action: 'connect', key: KEY })

const call = (id, date, duration, caller = '(661) 555-0102', status = 'Answered') => ({ id, date, caller, duration, status })
const deal = { ...NEW_DEAL, type: 'call', fee: 45, start: '2026-12-01' }

test('only real first calls after the start day are billed', () => {
  const calls = [call('early', '2026-12-01T07:59:00Z', 300), call('a', '2026-12-04T18:00:00Z', 188), call('short', '2026-12-05T18:00:00Z', 20, '1'), call('again', '2026-12-09T18:00:00Z', 96), call('missed', '2026-12-11T18:00:00Z', 0, '2', 'Missed'), call('later', '2027-01-04T18:00:00Z', 90)]
  assert.deepEqual(sortCalls(calls, deal).map((c) => [c.id, c.why]), [['a', ''], ['short', 'Under 60 seconds'], ['again', 'Same caller again'], ['missed', 'Missed call'], ['later', '']])
  // A caller who is already on an invoice still makes the next call a repeat.
  const left = linesFor(deal, { calls: calls.slice(0, 4), billed: new Set(['a']), today: '2026-12-20' })
  assert.equal(sum(left), 0)
})
test('commission covers finished, unpaid jobs, from price or assumed profit', () => {
  const job = (more) => ({ id: 'j', date: '2026-12-10', total: 3100, status: 'Done', pct: 0, paid: false, ...more })
  const d = { ...NEW_DEAL, type: 'commission', pct: 15, start: '2026-12-01' }
  const jobs = [job(), job({ id: 'p', paid: true }), job({ id: 'o', status: 'In Progress' }), job({ id: 'b', date: '2026-11-30' })]
  assert.equal(sum(linesFor(d, { jobs, today: '2026-12-20' })), 465)
  assert.equal(sum(linesFor({ ...d, base: 'profit', margin: 40 }, { jobs, today: '2026-12-20' })), 186)
  assert.equal(sum(linesFor(d, { jobs: [job({ pct: 10 })], today: '2026-12-20' })), 310)
})
test('a flat fee is billed once a month from its start, also at month ends', () => {
  assert.deepEqual(months('2026-12-31', '2027-03-01').map((m) => [m.from, m.to]), [['2026-12-31', '2027-01-30'], ['2027-01-31', '2027-02-27'], ['2027-02-28', '2027-03-30']])
  assert.deepEqual(months('2027-02-01', '2027-01-02'), [])
  assert.equal(sum(linesFor({ ...deal, type: 'mix', fee: 0, pct: 0, flat: 300 }, { today: '2026-12-31' })), 300)
})
test('bank fee stops at $5', () => assert.deepEqual(fees(1000), { card: 33.3, bank: 9 }))
test('the sample partners have something to bill', () => {
  const at = (id) => sum(openLines(mock, mock.partners.find((p) => p.id === id), '2027-01-02'))
  assert.deepEqual([at('p1'), at('p3'), at('p9')], [560, 315, 600])
})

test('only a signed-in person gets in, and the key never comes back', async () => {
  assert.equal((await ask({ action: 'send' }, { cookie: '' })).status, 401)
  assert.equal((await ask({ action: 'send' }, { 'content-type': 'text/plain' })).status, 415)
  assert.equal((await ask({ action: 'constructor' })).status, 400)
  for (const key of ['pk_live_abcdefghij123', 'rk_test_abcdefghij123', 'hello']) assert.equal((await ask({ action: 'connect', key })).status, 400)
  assert.deepEqual(await ask(), { status: 200, connected: false })
  await connect()
  assert.ok(!JSON.stringify(fake.writes).includes(KEY))
  const now = await ask()
  assert.ok(now.connected && !JSON.stringify(now).includes('rk_live'))
  await ask({ action: 'disconnect' })
  assert.equal((await ask()).connected, false)
})

test('sending an invoice saves it once with the right money', async () => {
  await connect()
  const out = await ask(invoice())
  assert.deepEqual(out, { status: 200, ok: true })
  const lines = stripe.calls.find((c) => c.path.endsWith('/add_lines')).form
  assert.deepEqual([lines.get('lines[0][amount]'), lines.get('lines[0][description]'), lines.get('lines[1][amount]')], ['30000', 'Replacement, 15% of $2,000.00', '9999'])
  const made = stripe.calls.find((c) => c.method === 'POST' && c.path === '/invoices').form
  assert.deepEqual([made.get('customer'), made.get('days_until_due'), made.get('auto_advance')], ['cus_1', '7', 'false'])
  const [row] = ledger()
  assert.deepEqual([row.fields.Status, row.fields.Amount, row.fields['Invoice Number'], row.fields.Items], ['Invoiced', 399.99, 'A-0001', `${ids.job}\nflat-2026-12-01`])
  assert.equal(fake.tables.Partners[0].fields['Stripe Customer'], 'cus_1')
  // The same job can't go on a second invoice.
  assert.match((await ask(invoice())).error, /already on an invoice/)
  assert.equal(ledger().length, 1)
})

test('a long invoice goes to Stripe 50 lines at a time', async () => {
  await connect()
  assert.equal((await ask(invoice({ lines: Array.from({ length: 51 }, (_, i) => ({ key: `k${i}`, what: 'Call', amount: 45 })) }))).ok, true)
  assert.deepEqual(stripe.calls.filter((c) => c.path.endsWith('/add_lines')).map((c) => [...c.form.keys()].length), [100, 2])
  assert.equal(ledger()[0].fields.Amount, 2295)
})

test('bad invoices are refused before Stripe hears about them', async () => {
  await connect()
  const before = stripe.calls.length
  const line = { key: 'a', what: 'x', amount: 5 }
  for (const more of [{ email: 'nope' }, { email: 'a@b.co, c@d.co' }, { lines: [] }, { lines: [{ ...line, amount: -5 }] }, { lines: [{ ...line, amount: 'x' }] }, { lines: [line, line] }, { lines: [{ ...line, amount: 0.1 }] }, { due: 99 }, { ref: 'x' }, { partnerId: 'recnope' }, { lines: Array.from({ length: 101 }, (_, i) => ({ ...line, key: `k${i}` })) }]) assert.equal((await ask(invoice(more))).status, 400, JSON.stringify(more).slice(0, 80))
  assert.equal(stripe.calls.length, before)
})

test('a refused send leaves nothing behind, an unclear one is kept', async () => {
  await connect()
  stripe.fail.send = (i, no) => no(400, 'x', 'Set a business name first.')
  assert.equal((await ask(invoice())).error, 'Stripe said: Set a business name first')
  assert.deepEqual([ledger().length, Object.keys(stripe.invoices).length], [0, 0])
  stripe.fail.send = (i) => { i.status = 'open'; i.number = 'A-2'; throw new Error('timeout') }
  const out = await ask(invoice())
  assert.match(out.warning, /may not have gone out/)
  assert.deepEqual([ledger()[0].fields.Status, ledger()[0].fields['Invoice Number']], ['Invoiced', 'A-2'])
})

test('a customer from another Stripe account is made again', async () => {
  await connect()
  fake.tables.Partners[0].fields['Stripe Customer'] = 'cus_old'
  await ask(invoice())
  assert.equal(fake.tables.Partners[0].fields['Stripe Customer'], 'cus_1')
})

test('a payment in Stripe marks the invoice and its jobs paid', async () => {
  await connect()
  await ask(invoice())
  assert.equal(await checkInvoices(), 0)
  Object.assign(stripe.invoices.in_1, { status: 'paid', status_transitions: { paid_at: Date.parse('2027-01-02T04:00:00Z') / 1000 } })
  assert.equal((await ask()).changed, 1)
  assert.deepEqual([ledger()[0].fields.Status, ledger()[0].fields['Paid On']], ['Paid', '2027-01-01'])
  assert.equal(fake.tables.Opportunities.find((r) => r.id === ids.job).fields['Commission Payment'], 'Paid')
  const d = shape(fake.tables, new Date('2027-01-02T20:00:00Z'))
  assert.equal(d.revenueSeries.at(-1).v, 399.99)
  assert.ok(d.notifications.some((n) => n.title === 'Invoice paid'))
  assert.match((await ask({ action: 'cancel', id: ledger()[0].id })).error, /already settled/)
})

test('remind, mark paid and cancel', async () => {
  await connect()
  await ask(invoice())
  const { id } = ledger()[0]
  assert.equal((await ask({ action: 'remind', id })).ok, true)
  assert.equal(stripe.calls.filter((c) => c.path.endsWith('/send')).length, 2)
  assert.equal((await ask({ action: 'cancel', id })).ok, true)
  assert.deepEqual([stripe.invoices.in_1.status, ledger()[0].fields.Status], ['void', 'Cancelled'])
  // What was on a cancelled invoice can be billed again.
  await ask(invoice({ ref: 'ref-2234567890abcdef' }))
  const second = ledger()[1].id
  assert.equal((await ask({ action: 'paid', id: second })).ok, true)
  assert.equal(stripe.calls.find((c) => c.path.endsWith('/pay')).form.get('paid_out_of_band'), 'true')
  assert.equal(ledger()[1].fields.Status, 'Paid')
})

test('an invoice Stripe no longer has can only be cancelled', async () => {
  await connect()
  await ask(invoice())
  delete stripe.invoices.in_1
  const { id } = ledger()[0]
  assert.equal(await checkInvoices(), 0)
  assert.equal((await ask({ action: 'paid', id })).status, 400)
  assert.equal((await ask({ action: 'cancel', id })).ok, true)
  assert.equal(ledger()[0].fields.Status, 'Cancelled')
})

test('deals are checked, saved once and read back', async () => {
  fake.tables.Agreements = []
  const good = { ...NEW_DEAL, type: 'commission', pct: 15, base: 'profit', margin: 40, start: '2027-01-02' }
  for (const bad of [{ type: 'x' }, { pct: 0 }, { pct: 101 }, { start: '' }, { due: 30 }, { margin: 0 }, { type: 'mix' }, { type: 'flat', flat: -1 }]) assert.equal((await save({ action: 'saveDeal', id: ids.partner, deal: { ...good, ...bad } })).status, 400, JSON.stringify(bad))
  assert.equal((await save({ action: 'saveDeal', id: ids.partner, deal: good })).status, 200)
  assert.deepEqual(shape(fake.tables).partners[0].deal, good)
  await save({ action: 'saveDeal', id: ids.partner, deal: { ...good, type: 'flat', flat: 500 } })
  assert.equal(fake.tables.Agreements.length, 1)
  assert.deepEqual([shape(fake.tables).partners[0].deal.type, shape(fake.tables).partners[0].deal.flat], ['flat', 500])
})

test('a finished job gets the share from the deal', async () => {
  Object.assign(fake.tables.Agreements[0].fields, { Model: 'Commission', 'Commission From': 'profit', 'Assumed Profit %': 0.4, 'Start Date': '2026-12-01' })
  const job = { action: 'addJob', partnerId: ids.partner, jobId: '', name: 'Cy', what: 'New heater', total: 1000, date: '2026-12-22' }
  for (const bad of [{ total: 0 }, { name: '' }, { what: '' }, { date: 'x' }, { partnerId: 'x' }, { jobId: ids.repeat }]) assert.equal((await save({ ...job, ...bad })).status, 400, JSON.stringify(bad))
  assert.equal((await save(job)).status, 200)
  assert.equal((await save({ ...job, jobId: ids.lead })).status, 200)
  const d = shape(fake.tables)
  const mine = d.jobs.filter((j) => j.date === '2026-12-22')
  assert.deepEqual(mine.map((j) => [j.total, j.pct, j.status]), [[1000, 6, 'Done'], [1000, 6, 'Done']])
  assert.equal(d.clients.find((c) => c.name === 'Ann').stage, 'Job Done')
})
