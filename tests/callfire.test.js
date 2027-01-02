import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import api from '../netlify/functions/callfire.js'
import { sessionCookie } from '../netlify/lib/session.js'
import { shape } from '../netlify/lib/shape.js'
import { withPhone } from '../src/lib/phone.js'
import { base, fakeCallfire } from './fixtures.js'

let fake
beforeEach(() => {
  Object.assign(process.env, { GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 's', ADMIN_GITHUB_USERS: 'boss', SESSION_SECRET: 'x'.repeat(32), CALLFIRE_LOGIN: 'me', CALLFIRE_PASSWORD: 'pw' })
  fake = fakeCallfire()
  globalThis.fetch = fake.handler
})

const ask = (query = '', cookie = sessionCookie({ id: 1, login: 'boss' }).split(';')[0]) => api(new Request(`https://hq.example/api/callfire${query}`, { headers: { cookie } }))
const read = async (query) => (await ask(query)).json()

test('CallFire needs a sign-in', async () => {
  for (const q of ['', '?find=local&area=912', '?recording=5']) assert.equal((await ask(q, '')).status, 401)
  assert.equal(fake.sent.length, 0)
})

test('searching sends CallFire what it can filter, and picks the rest here', async () => {
  const { numbers, looked } = await read('?find=local&area=912')
  assert.deepEqual([looked, numbers[0]], [2, { number: '(912) 555-0141', city: 'Savannah', state: 'GA', zip: '31401', tollFree: false }])
  await ask('?find=local&zip=31401')
  await ask('?find=local&city=Savannah&state=ga')
  await ask('?find=local&area=912&digits=555&match=starts')
  assert.deepEqual(fake.sent.map((s) => s.url.search), ['?limit=100&prefix=1912', '?limit=100&zipcode=31401', '?limit=100&city=Savannah&state=GA', '?limit=100&prefix=1912555'])
  assert.equal(fake.sent[0].auth, `Basic ${btoa('me:pw')}`)
  assert.deepEqual((await read('?find=local&area=912&digits=20&match=ends')).numbers.map((n) => n.number), ['(912) 555-7020'])
  assert.deepEqual((await read('?find=tollfree&area=877')).numbers.map((n) => n.number), ['(877) 555-0142'])
  for (const bad of ['local', 'local&area=9', 'local&zip=1', 'local&state=Cal', 'local&area=912&digits=x', 'tollfree&area=912', 'cars']) assert.equal((await ask(`?find=${bad}`)).status, 400)
})

test('the account gives numbers with their settings, and every page of calls', async () => {
  const a = await read()
  assert.equal(a.connected, true)
  assert.equal(a.error, '')
  assert.deepEqual(a.numbers.map((n) => [n.number, n.city, n.forwardTo, n.whisper, n.recorded, n.voicemail]), [
    ['(559) 555-0110', 'Fresno CA', ['(559) 555-0199'], true, true, false],
    ['(701) 555-0199', 'Fargo ND', [], false, false, false],
  ])
  assert.deepEqual([a.calls.length, a.callTotal], [250, 250])
  const answered = a.calls.find((c) => c.id === 'cf1000')
  assert.deepEqual([answered.status, answered.duration, answered.recording, answered.caller], ['Answered', 65, '/api/callfire?recording=77', '(559) 555-0123'])
  assert.equal(a.calls.find((c) => c.id === 'cf1001').status, 'Missed')
})

test('a broken call log still shows the numbers', async () => {
  globalThis.fetch = async (url, o) => (new URL(url).pathname.endsWith('/calls') ? Response.json({}, { status: 400 }) : fake.handler(url, o))
  const a = await read()
  assert.equal(a.numbers.length, 2)
  assert.match(a.error, /calls, code 400/)
})

test('a refusal gives the code and CallFire\'s words, and never the login', async (t) => {
  const log = t.mock.method(console, 'warn', () => {})
  Object.assign(process.env, { CALLFIRE_LOGIN: 'a1b2c3', CALLFIRE_PASSWORD: 'd4e5f6' })
  for (const [status, body, expected] of [[401, { message: 'No user a1b2c3.' }, /code 401.*not valid: "No user …"$/], [403, { message: '' }, /code 403.*not allowed to do that$/]]) {
    globalThis.fetch = async () => Response.json(body, { status })
    const refused = await read()
    assert.equal(refused.connected, false)
    assert.match(refused.error, expected)
  }
  assert.ok(log.mock.calls.length)
  assert.ok(!/a1b2c3|d4e5f6/.test(log.mock.calls.map((c) => c.arguments.join()).join()))
  delete process.env.CALLFIRE_LOGIN
  assert.deepEqual(await read(), { connected: false })
})

test('stray spaces around the saved login are ignored', async () => {
  Object.assign(process.env, { CALLFIRE_LOGIN: ' me ', CALLFIRE_PASSWORD: 'pw\n' })
  await read()
  assert.equal(fake.sent[0].auth, `Basic ${btoa('me:pw')}`)
})

test('recordings play through the site', async () => {
  const res = await ask('?recording=77')
  assert.equal(res.headers.get('content-type'), 'audio/mpeg')
  assert.equal(await res.text(), 'mp3')
  assert.equal((await ask('?recording=../me')).status, 400)
})

test('a number in both places is one number, with its site on its calls', async () => {
  const d = withPhone(shape(base()), await read())
  assert.deepEqual(d.numbers.map((n) => [n.number, n.status, n.calls]), [['(701) 555-0199', 'Assigned - Trial', 127], ['(559) 555-0110', 'In CallFire', 125]])
  assert.equal(d.calls.length, 252)
  assert.equal(d.calls.find((c) => c.id === 'cf1001').site, 'Appliance Heros')
  assert.deepEqual(['cf1001', 'cf1000'].map((id) => d.calls.find((c) => c.id === id).campaign), ['Water Heater', ''])
  assert.equal(d.calls.find((c) => c.id === 'cf1000').city, 'Fresno CA')
})
