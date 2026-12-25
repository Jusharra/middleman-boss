import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import api from '../netlify/functions/callfire.js'
import { sessionCookie } from '../netlify/lib/session.js'
import { buy, wallet } from '../netlify/lib/shop.js'
import { fakeCallfire } from './fixtures.js'

let fake
const now = async () => {}
beforeEach(() => {
  Object.assign(process.env, { GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 's', ADMIN_GITHUB_USERS: 'boss', SESSION_SECRET: 'x'.repeat(32), CALLFIRE_LOGIN: 'me', CALLFIRE_PASSWORD: 'pw' })
  fake = fakeCallfire()
  globalThis.fetch = fake.handler
})
const orders = () => fake.sent.filter((s) => s.method === 'POST')

test('nothing is ordered without a sign-in, a yes and a real number', async () => {
  const cookie = sessionCookie({ id: 1, login: 'boss' }).split(';')[0]
  const send = (body, c = cookie) => api(new Request('https://hq.example/api/callfire', { method: 'POST', headers: { cookie: c, 'content-type': 'application/json' }, body: JSON.stringify({ action: 'buyNumber', ...body }) }))
  assert.equal((await send({ number: '9125550141', confirmed: true }, '')).status, 401)
  assert.equal((await send({ number: '9125550141' })).status, 400)
  assert.equal((await send({ number: '911', confirmed: true })).status, 400)
  assert.equal(orders().length, 0)
})

test('buying orders that one number, and only once', async () => {
  assert.deepEqual(await buy('19125550141', now), { bought: true, number: '(912) 555-0141', cost: 10 })
  assert.deepEqual(orders().map((o) => o.body), [{ numbers: ['19125550141'] }])
  assert.match((await buy('19125550141', now)).problem, /already have/)
  assert.equal(orders().length, 1)
})

test('a failed, lost or slow order says so', async () => {
  fake.failNext({ status: 'PAYMENT_ERROR', localNumbers: { fulfilled: [] } })
  assert.match((await buy('19125550141', now)).problem, /payment error.*Add credit/)
  fake.failNext({ localNumbers: { fulfilled: [] } })
  assert.match((await buy('19125550141', now)).problem, /Someone else/)
  fake.failNext({ status: 'PROCESSING', localNumbers: { fulfilled: [] } })
  assert.equal((await buy('19125550141', now)).bought, false)
})

test('the wallet shows credit and past prices', async () => {
  assert.deepEqual(await wallet(), { credits: 42, local: 10, tollfree: null })
})
