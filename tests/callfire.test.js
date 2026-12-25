import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import api from '../netlify/functions/callfire.js'
import { sessionCookie } from '../netlify/lib/session.js'

let sent
beforeEach(() => {
  Object.assign(process.env, { GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 's', ADMIN_GITHUB_USERS: 'boss', SESSION_SECRET: 'x'.repeat(32), CALLFIRE_LOGIN: 'me', CALLFIRE_PASSWORD: 'pw' })
  sent = []
  globalThis.fetch = async (url, options) => {
    sent.push([url, options.headers.Authorization])
    return Response.json({ items: [{ number: '19125550141', nationalFormat: '(912) 555-0141', region: { city: 'SAVANNAH', state: 'GA' } }] })
  }
})

const ask = (query = '', cookie = sessionCookie({ id: 1, login: 'boss' }).split(';')[0]) => api(new Request(`https://hq.example/api/callfire${query}`, { headers: { cookie } }))

test('CallFire needs a sign-in', async () => {
  assert.equal((await ask('', '')).status, 401)
  assert.equal(sent.length, 0)
})

test('searching by area code and ZIP', async () => {
  assert.deepEqual(await (await ask('?near=912')).json(), { numbers: [{ number: '(912) 555-0141', city: 'SAVANNAH GA' }] })
  await ask('?near=31401')
  assert.deepEqual(sent.map(([u]) => u.split('?')[1]), ['limit=20&prefix=1912', 'limit=20&zipcode=31401'])
  assert.equal(sent[0][1], `Basic ${btoa('me:pw')}`)
  assert.equal((await ask('?near=9')).status, 400)
})

test('status says connected only when CallFire accepts the login', async () => {
  assert.deepEqual(await (await ask()).json(), { connected: true })
  globalThis.fetch = async () => Response.json({}, { status: 401 })
  const refused = await (await ask()).json()
  assert.equal(refused.connected, false)
  assert.match(refused.error, /refused the login/)
  delete process.env.CALLFIRE_LOGIN
  assert.deepEqual(await (await ask()).json(), { connected: false })
})
