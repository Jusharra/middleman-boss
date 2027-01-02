import test from 'node:test'
import assert from 'node:assert/strict'
import { shape } from '../netlify/lib/shape.js'
import { before, change, daysIn, lastDays, leadTotals } from '../src/lib/leadTotals.js'
import { base } from './fixtures.js'

const call = (id, day, caller, more) => ({ id, date: `${day}T20:00:00.000Z`, caller, site: 'Roadside', job: false, ...more })
const job = (day, stage, value, form = '') => ({ id: day + stage, date: day, stage, value, form, at: `${day}T20:00:00.000Z` })
const client = (id, phone, jobs, email = '') => ({ id, phone, email, jobs })
const dec = { from: '2026-12-01', to: '2026-12-31' }

test('a person counts once, where they first got in touch', () => {
  const data = {
    calls: [call('a', '2026-12-02', '(559) 555-0101'), call('b', '2026-12-05', '559-555-0101'), call('c', '2026-12-06', 'Unknown caller'), call('d', '2026-12-07', 'Unknown caller'), call('e', '2026-11-30', '(559) 555-0109')],
    clients: [client('k1', '(559) 555-0101', [job('2026-12-09', 'New Lead', 0, 'Roadside')]), client('k2', '(559) 555-0102', [job('2026-12-10', 'New Lead', 0, 'Plumbing')]), client('k3', '(559) 555-0103', [job('2026-12-10', 'Paid', 900)])],
    emails: [{ id: 'm1', kind: 'site', date: '2026-12-10T20:01:00.000Z', phone: '5595550102', email: '', site: 'Plumbing' }, { id: 'm2', kind: 'partner', date: '2026-12-10T20:01:00.000Z', phone: '', email: 'x@example.com', site: '' }],
  }
  assert.deepEqual(leadTotals(data, dec), { total: 4, call: 3, form: 1, won: 0, rate: 0, value: 0 })
  assert.equal(leadTotals(data, { ...dec, site: 'Plumbing' }).total, 1)
})

test('a job counts for the last contact before it, and only when it was won', () => {
  const data = {
    calls: [call('a', '2026-11-05', '(559) 555-0101'), call('b', '2026-12-05', '(559) 555-0101'), call('c', '2026-12-06', '(559) 555-0102'), call('d', '2026-12-06', '(559) 555-0103', { job: true })],
    clients: [client('k1', '(559) 555-0101', [job('2026-11-07', 'Paid', 300), job('2026-12-08', 'Booked', 200)]), client('k2', '(559) 555-0102', [job('2026-12-08', 'Lost', 999)])],
    emails: [],
  }
  const now = leadTotals(data, dec)
  assert.deepEqual([now.total, now.won, now.value], [3, 2, 200])
  assert.deepEqual([leadTotals(data, { from: '2026-11-01', to: '2026-11-30' }).value], [300])
})

test('form requests saved in Airtable are recognized', () => {
  const raw = base()
  raw.Opportunities[0].fields.Notes = 'City: Fargo\nRequest from Appliance Heros, page /repair\nDetails: no heat'
  const data = shape(raw)
  assert.equal(data.clients.find((c) => c.name === 'Ann').jobs[0].form, 'Appliance Heros')
  assert.deepEqual([leadTotals(data, dec).call, leadTotals(data, dec).form], [2, 1])
})

test('periods and changes', () => {
  const range = lastDays(30, Date.parse('2027-01-02T09:00:00Z'))
  assert.deepEqual(range, { from: '2026-12-04', to: '2027-01-02' })
  assert.deepEqual([daysIn(range), before(range)], [30, { from: '2026-11-04', to: '2026-12-03' }])
  assert.deepEqual([change(3, 2).text, change(1, 2).tone, change(1, 0).text, change(0, 0).text], ['+50.0%', 'down', 'Up from 0', 'No change'])
})
