import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import api from '../netlify/functions/airtable.js'
import { sessionCookie } from '../netlify/lib/session.js'
import { shape } from '../netlify/lib/shape.js'
import { byStatus, lastCheck, noAddress } from '../src/lib/inbox.js'
import { fakeAirtable, ids } from './fixtures.js'

let air
beforeEach(() => {
  Object.assign(process.env, { GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 's', ADMIN_GITHUB_USERS: 'boss', SESSION_SECRET: 'x'.repeat(32), AIRTABLE_TOKEN: 't', AIRTABLE_BASE_ID: 'b' })
  air = fakeAirtable()
  globalThis.fetch = air.handler
})
const send = (body) => api(new Request('https://hq.example/api/data', { method: 'POST', headers: { cookie: sessionCookie({ id: 1, login: 'boss' }).split(';')[0], 'content-type': 'application/json' }, body: JSON.stringify(body) }))
const mail = () => air.tables.Emails[0]

test('emails reach the page, and one that needs a reply rings the bell', () => {
  const d = shape(air.tables)
  assert.deepEqual([d.emails[0].name, d.emails[0].status, d.emails[0].drafted], ['Pat', 'Needs Reply', true])
  assert.ok(d.notifications.some((n) => n.title === 'Email needs your reply' && n.body === 'Pat: Re: free calls'))
  assert.equal(byStatus(d.emails)['Needs Reply'].length, 1)
  assert.equal(lastCheck(d.inboxes), '2026-12-20T17:00:00.000Z')
  assert.equal(noAddress(d.partners).length, 1)
})

test('a link that does not go to Gmail is dropped', () => {
  mail().fields['Gmail Link'] = 'javascript:alert(1)'
  assert.equal(shape(air.tables).emails[0].url, '')
})

test('linking an email to a partner saves their address once', async () => {
  assert.equal((await send({ action: 'linkEmail', id: mail().id, partnerId: ids.partner })).status, 200)
  assert.equal(air.tables.Partners[0].fields.Email, 'pat@north.example')
  assert.equal(shape(air.tables).emails[0].partner, 'North Plumbing')
  mail().fields['From Email'] = 'other@north.example'
  await send({ action: 'linkEmail', id: mail().id, partnerId: ids.partner })
  assert.equal(air.tables.Partners[0].fields.Email, 'pat@north.example')
})

test('emails can be marked done and inboxes switched off', async () => {
  await send({ action: 'markEmail', id: mail().id, done: true })
  assert.equal(mail().fields.Status, 'Done')
  assert.ok(!shape(air.tables).notifications.some((n) => n.title === 'Email needs your reply'))
  await send({ action: 'setInbox', id: air.tables.Inboxes[0].id, on: false })
  assert.equal(shape(air.tables).inboxes[0].on, false)
  for (const bad of [{ action: 'markEmail', id: 'x' }, { action: 'linkEmail', id: mail().id, partnerId: 'x' }, { action: 'setInbox' }]) assert.equal((await send(bad)).status, 400)
})
