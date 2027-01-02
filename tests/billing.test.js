import test from 'node:test'
import assert from 'node:assert/strict'
import { fees, linesFor, sortCalls, sum } from '../src/lib/billing.js'
import { callLog, deals } from '../src/data/billing.js'
import { jobs } from '../src/data/mock.js'

test('only real first calls are billed', () => {
  const rows = sortCalls(callLog.p3, deals.p3)
  assert.equal(rows.filter((c) => !c.why).length, 9)
  assert.deepEqual(rows.filter((c) => c.why).map((c) => c.why), ['Under 60 seconds', 'Same customer again', 'Missed call', 'Under 60 seconds'])
  assert.equal(sum(linesFor(deals.p3, { calls: callLog.p3 })), 405)
})
test('commission covers finished, unpaid jobs only', () => {
  const mine = jobs.filter((j) => j.partnerId === 'p1')
  assert.equal(sum(linesFor(deals.p1, { jobs: mine })), 560)
  assert.equal(sum(linesFor({ ...deals.p1, pct: 15, base: 'profit', margin: 40 }, { jobs: mine })), 336)
  assert.equal(sum(linesFor({ type: 'mix', flat: 300, pct: 5, base: 'price' }, { jobs: mine })), 580)
})
test('bank fee stops at $5', () => assert.deepEqual(fees(1000), { card: 33.3, bank: 9 }))
