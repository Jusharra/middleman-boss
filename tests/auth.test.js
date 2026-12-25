import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import auth from '../netlify/functions/auth.js'
import airtable from '../netlify/functions/airtable.js'

const site = 'https://hq.example'
const go = (path, cookie, method = 'GET') => auth(new Request(site + path, { method, headers: cookie ? { cookie } : {} }))
const pick = (res, name) => res.headers.getSetCookie().find((c) => c.startsWith(name))?.split(';')[0]

let account
beforeEach(() => {
  Object.assign(process.env, { GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 'shh', ADMIN_GITHUB_USERS: 'Boss, 42', SESSION_SECRET: 'x'.repeat(32) })
  account = { id: 1, login: 'boss' }
  globalThis.fetch = async (u) => Response.json(String(u).includes('access_token') ? { access_token: 't' } : account)
})

async function signIn() {
  const start = await go('/api/auth/login')
  const state = new URL(start.headers.get('location')).searchParams.get('state')
  return go(`/api/auth/callback?code=c&state=${state}`, pick(start, '__Host-hq_state'))
}

test('the allowed account gets in, and signs out', async () => {
  const res = await signIn()
  assert.equal(res.headers.get('location'), '/')
  const cookie = pick(res, '__Host-hq_session')
  const me = await go('/api/auth/me', cookie)
  assert.deepEqual((await me.json()).user, { id: 1, login: 'boss' })
  const out = await go('/api/auth/logout', cookie, 'POST')
  assert.equal(pick(out, '__Host-hq_session'), '__Host-hq_session=')
})

test('an account can be allowed by id', async () => {
  account = { id: 42, login: 'renamed' }
  assert.ok(pick(await signIn(), '__Host-hq_session'))
})

test('any other GitHub account is refused', async () => {
  account = { id: 7, login: 'stranger' }
  const res = await signIn()
  assert.equal(res.headers.get('location'), '/?login=denied')
  assert.equal(pick(res, '__Host-hq_session'), undefined)
})

test('a callback with the wrong state is refused', async () => {
  const res = await go('/api/auth/callback?code=c&state=bad', '__Host-hq_state=good')
  assert.equal(res.headers.get('location'), '/?login=failed')
})

test('forged, expired and removed sessions are refused', async (t) => {
  const cookie = pick(await signIn(), '__Host-hq_session')
  const mac = cookie.split('.')[1]
  const forged = Buffer.from(JSON.stringify({ id: 1, login: 'boss', exp: Date.now() * 2 })).toString('base64url')
  assert.equal((await go('/api/auth/me', `__Host-hq_session=${forged}.${mac}`)).status, 401)
  t.mock.timers.enable({ apis: ['Date'], now: Date.now() + 31 * 864e5 })
  assert.equal((await go('/api/auth/me', cookie)).status, 401)
  t.mock.timers.reset()
  process.env.ADMIN_GITHUB_USERS = 'someone-else'
  assert.equal((await go('/api/auth/me', cookie)).status, 401)
})

test('Airtable data needs a sign-in', async () => {
  const ask = (cookie) => airtable(new Request(site + '/?table=Nope', { headers: cookie ? { cookie } : {} }))
  assert.equal((await ask()).status, 401)
  process.env.AIRTABLE_TOKEN = 't'
  const ok = await ask(pick(await signIn(), '__Host-hq_session'))
  assert.notEqual(ok.status, 401)
})

test('missing settings means demo mode, never a session', async () => {
  const cookie = pick(await signIn(), '__Host-hq_session')
  delete process.env.SESSION_SECRET
  assert.equal((await go('/api/auth/me', cookie)).status, 501)
})
