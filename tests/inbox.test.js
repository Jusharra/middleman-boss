import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import api from '../netlify/functions/airtable.js'
import inboxApi from '../netlify/functions/inbox.js'
import { checkInbox, loader } from '../netlify/lib/inboxes.js'
import { MailError, newText } from '../netlify/lib/mail.js'
import { seal, unseal } from '../netlify/lib/secret.js'
import { sessionCookie } from '../netlify/lib/session.js'
import { shape } from '../netlify/lib/shape.js'
import { formFields, kindOf, request, noFooter } from '../netlify/lib/sort.js'
import { byStatus, lastCheck, noAddress, summaryOf } from '../src/lib/inbox.js'
import { fakeAirtable, ids } from './fixtures.js'

let air
beforeEach(() => {
  Object.assign(process.env, { GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 's', ADMIN_GITHUB_USERS: 'boss', SESSION_SECRET: 'x'.repeat(32), AIRTABLE_TOKEN: 't', AIRTABLE_BASE_ID: 'b' })
  air = fakeAirtable()
  globalThis.fetch = air.handler
})
const post = (fn, body, cookie = sessionCookie({ id: 1, login: 'boss' }).split(';')[0]) => fn(new Request('https://hq.example/api/x', { method: 'POST', headers: { cookie, 'content-type': 'application/json' }, body: JSON.stringify(body) }))
const send = (body) => post(api, body)
const mail = () => air.tables.Emails[0]
const box = () => air.tables.Inboxes[0]

test('emails reach the page, and one that needs a reply rings the bell', () => {
  const d = shape(air.tables)
  assert.deepEqual([d.emails[0].name, d.emails[0].status, d.emails[0].inboxId], ['Pat', 'Needs Reply', box().id])
  assert.ok(d.notifications.some((n) => n.title === 'Email needs your reply' && n.body === 'Pat: Re: free calls'))
  assert.equal(byStatus(d.emails)['Needs Reply'].length, 1)
  assert.equal(summaryOf(d.emails), '1 email needs you')
  assert.equal(lastCheck(d.inboxes), '2026-12-20T17:00:00.000Z')
  assert.equal(noAddress(d.partners).length, 1)
})

test('the password never reaches the page', () => {
  assert.ok(!JSON.stringify(shape(air.tables)).includes('v1.locked'))
})

test('an inbox without a password, and its emails, stay off the page', () => {
  delete box().fields.Password
  const d = shape(air.tables)
  assert.deepEqual([d.inboxes.length, d.emails.length], [0, 0])
})

test('a partner who has been quiet for three days needs a follow-up', () => {
  mail().fields.Status = 'Waiting'
  assert.equal(shape(air.tables, new Date('2026-12-21T00:00:00Z')).emails[0].status, 'Waiting')
  assert.equal(shape(air.tables, new Date('2026-12-25T00:00:00Z')).emails[0].status, 'Follow Up')
})

test('linking an email to a partner saves their address once', async () => {
  assert.equal((await send({ action: 'linkEmail', id: mail().id, partnerId: ids.partner })).status, 200)
  assert.equal(air.tables.Partners[0].fields.Email, 'pat@north.example')
  assert.equal(shape(air.tables).emails[0].partner, 'North Plumbing')
  mail().fields['From Email'] = 'other@north.example'
  await send({ action: 'linkEmail', id: mail().id, partnerId: ids.partner })
  assert.equal(air.tables.Partners[0].fields.Email, 'pat@north.example')
})

test('emails can be marked done', async () => {
  await send({ action: 'markEmail', id: mail().id, done: true })
  assert.equal(mail().fields.Status, 'Done')
  assert.ok(!shape(air.tables).notifications.some((n) => n.title === 'Email needs your reply'))
  for (const bad of [{ action: 'markEmail', id: 'x' }, { action: 'linkEmail', id: mail().id, partnerId: 'x' }]) assert.equal((await send(bad)).status, 400)
})

test('a password only opens again for its own address and secret', () => {
  const locked = seal('hunter 2', 'me@example.com')
  assert.ok(!locked.includes('hunter'))
  assert.equal(unseal(locked, 'me@example.com'), 'hunter 2')
  assert.equal(unseal(locked, 'you@example.com'), '')
  process.env.SESSION_SECRET = 'y'.repeat(32)
  assert.equal(unseal(locked, 'me@example.com'), '')
})

const inbox = { Mailbox: 'me@example.com', Service: 'Roadside Assistance', Show: 'site,partner,business', 'Always Show': 'Example LLC' }
const partners = [{ id: 'p1', fields: { Email: 'pat@north.example' } }, { id: 'p2', fields: { Email: 'sam@gmail.com' } }]
const from = (email, more) => ({ email, bulk: false, words: [], ...more })

test('only business email is kept', () => {
  const kind = (m, i = inbox) => kindOf(m, i, partners)
  assert.equal(kind(from('formresponses@netlify.com')), 'site')
  assert.equal(kind(from('pat@north.example')), 'partner')
  assert.equal(kind(from('office@north.example')), 'partner')
  assert.equal(kind(from('sam@gmail.com')), 'partner')
  assert.equal(kind(from('someone@gmail.com')), '')
  assert.equal(kind(from('new@tow.example', { words: ['Roadside Assistance'] })), 'partner')
  assert.equal(kind(from('no-reply@insurer.example', { words: ['Roadside Assistance'] })), '')
  assert.equal(kind(from('ads@tow.example', { words: ['Roadside Assistance'], bulk: true })), '')
  assert.equal(kind(from('team@netlify.com')), 'business')
  assert.equal(kind(from('team@netlify.com', { bulk: true })), '')
  assert.equal(kind(from('x@evilnetlify.com')), '')
  assert.equal(kind(from('bank@bank.example', { words: ['Example LLC'] })), 'business')
  assert.equal(kind(from('me@example.com', { words: ['Example LLC'] })), '')
  assert.equal(kind(from('pat@north.example'), { ...inbox, Show: 'site' }), '')
  assert.equal(kind(from('someone@gmail.com'), { ...inbox, Folder: 'HQ' }), 'partner')
  assert.equal(kind(from('ads@tow.example', { bulk: true }), { ...inbox, Folder: 'HQ' }), 'business')
  assert.equal(kind(from('formresponses@netlify.com'), { ...inbox, Folder: 'HQ' }), 'site')
})

const FORM = 'You have a new form submission\n\nName: Ann Lee\nPhone: (555) 010-0100\nService: Flat Tire\nLocation:\nMain St\nPage: https://north-plumbing.example/x\n'
test('a website request is read from the form email', () => {
  assert.deepEqual([formFields(FORM).name, formFields(FORM).location], ['Ann Lee', 'Main St'])
  const r = request({ subject: 'New submission', text: FORM }, [{ fields: { 'Site Name': 'North', 'Custom Domain': 'https://north-plumbing.example' } }])
  assert.deepEqual([r.name, r.phone, r.service, r.site, r.summary], ['Ann Lee', '(555) 010-0100', 'Flat Tire', 'North', 'Flat Tire. Main St'])
})

const INTAKE = '**Ann Lee** - +15555550100\n\n**Service:** Flat Tire\n\n**Issue:** Left rear is flat\n\n**Vehicle:** 2019 Honda Civic (Gas)\n\n**Where:** Fresno - Shaw and Blackstone\n\n**Safety:** Safe\n\n**Summary:** Ann has a flat.\n\nNext: wait for their location text.'
test('a roadside intake email from Airtable is a customer request', () => {
  const mail = from('noreply@airtableemail.com', { subject: 'New roadside call: Flat Tire in Fresno', text: INTAKE })
  assert.equal(kindOf(mail, inbox, partners), 'site')
  assert.equal(kindOf({ ...mail, subject: 'Your weekly digest' }, inbox, partners), '')
  const r = request(mail, [{ fields: { 'Site Name': 'Pest Control' } }, { fields: { 'Site Name': 'Back To Action Roadside Repair' } }])
  assert.deepEqual([r.name, r.phone, r.service, r.site], ['Ann Lee', '+15555550100', 'Flat Tire', 'Back To Action Roadside Repair'])
  assert.equal(r.summary, 'Flat Tire. Left rear is flat. 2019 Honda Civic (Gas). Fresno - Shaw and Blackstone. Safe')
})

test('a real style Netlify form email is read in full, without its unsubscribe link', () => {
  const text = 'City:\nFresno, CA\n\nPage:\n\nName:\nAnn \n\nPhone:\n5555550100\n\nService Needed:\nflat-tire-change-repair\n\nTire size (optional):\n255/30/26\n\nDoes your car have lane-assist/ADAS sensors?\n\nDescription:\nNeeds a swap.\n\n---\nUnsubscribe from these form notifications: https://app.netlify.com/x?token=abc'
  const r = request(from('formresponses@netlify.com', { subject: 'curbside auto', text }), [{ fields: { 'Site Name': 'Back To Action Roadside Repair', 'GitHub Repo': 'https://github.com/x/curbside-auto' } }])
  assert.deepEqual([r.name, r.service, r.site, r.summary], ['Ann', 'Flat Tire Change Repair', 'Back To Action Roadside Repair', 'Flat Tire Change Repair. Fresno, CA. 255/30/26. Needs a swap'])
  assert.ok(!noFooter(text).includes('token'))
})

test('older messages quoted under a reply are left out', () => {
  assert.equal(newText('Yes please\r\n\r\nOn Mon, Dec 1, 2026 at 9:00 AM Me <me@x.com>\r\nwrote:\r\n> Hi'), 'Yes please')
})

const reader = (mails) => async (login, from, keep) => ({ next: '1:9', mails: (await keep(mails)).map((m) => ({ ...m, text: m.text || 'Hello' })) })
const msg = (id, email, more) => ({ uid: 1, id, email, name: 'Pat', subject: 'Re: free calls', date: '2026-12-22T00:00:00.000Z', bulk: false, words: [], ...more })
test('a check saves new business email once, and joins it to its conversation', async () => {
  box().fields.Password = seal('pw', 'me@example.com')
  const mails = [msg('<2@x>', 'pat@north.example', { words: ['Roadside Assistance'] }), msg('<3@x>', 'formresponses@netlify.com', { subject: 'New submission', text: FORM }), msg('<4@x>', 'friend@gmail.com', { text: 'private' })]
  await checkInbox(box(), loader(), reader(mails))
  await checkInbox(box(), loader(), reader(mails))
  assert.equal(air.tables.Emails.length, 2)
  assert.deepEqual([mail().fields['Thread ID'], mail().fields.Message], ['<2@x>', 'Hello'])
  assert.deepEqual([air.tables.Emails[1].fields.Kind, air.tables.Emails[1].fields.Phone], ['site', '(555) 010-0100'])
  assert.ok(!JSON.stringify(air.tables).includes('private'))
  assert.equal(box().fields['Read Up To'], '1:9')
})

test('an inbox that stops working says so', async () => {
  box().fields.Password = seal('pw', 'me@example.com')
  await checkInbox(box(), loader(), async () => { throw new MailError('No luck') })
  assert.equal(shape(air.tables).inboxes[0].problem, 'No luck')
  assert.ok(shape(air.tables).notifications.some((n) => n.title === 'An inbox stopped working'))
})

test('the inbox actions need a sign-in and refuse bad input', async () => {
  assert.equal((await post(inboxApi, { action: 'check' }, 'x=1')).status, 401)
  const good = { action: 'add', provider: 'Gmail', mailbox: 'new@example.com', password: 'p', service: 'Main business', show: ['site'] }
  for (const bad of [{ action: 'toString' }, { ...good, provider: 'constructor' }, { ...good, mailbox: 'x' }, { ...good, password: ' ' }, { ...good, service: '' }, { ...good, show: [] }, { ...good, mailbox: 'ME@example.com' }, { action: 'send', id: mail().id, text: ' ' }, { action: 'send', id: 'x', text: 'Hi' }]) {
    assert.equal((await post(inboxApi, bad)).status, 400, JSON.stringify(bad))
  }
})

test('a Gmail inbox can be connected by signing in with Google', async (t) => {
  const { default: callback } = await import('../netlify/functions/google.js')
  const ask = (more) => post(inboxApi, { action: 'google', mailbox: 'new@gmail.com', clientId: '1-a.apps.googleusercontent.com', clientSecret: 'shh', service: 'Main business', show: ['site'], ...more })
  assert.equal((await ask({ clientId: 'nope' })).status, 400)
  const res = await ask()
  const to = new URL((await res.json()).url)
  assert.deepEqual([to.host, to.searchParams.get('redirect_uri'), to.searchParams.get('access_type')], ['accounts.google.com', 'https://hq.example/api/google/callback', 'offline'])
  const added = air.tables.Inboxes[1]
  assert.ok(!added.fields.On && !JSON.stringify(added).includes('shh'))
  const visit = (query, state = res.headers.get('set-cookie').split(';')[0]) => callback(new Request('https://hq.example/api/google/callback?' + query, { headers: { cookie: `${sessionCookie({ id: 1, login: 'boss' }).split(';')[0]}; ${state}` } }))
  assert.equal((await visit('code=x&state=wrong')).headers.get('location'), '/outreach')
  let answer = { error: 'invalid_client' }
  globalThis.fetch = (url, o) => (String(url).includes('oauth2.googleapis') ? Promise.resolve(Response.json(answer, { status: answer.error ? 401 : 200 })) : air.handler(url, o))
  const good = `code=x&state=${to.searchParams.get('state')}`
  await visit(good)
  assert.match(added.fields.Problem, /client ID and secret/)
  answer = { access_token: 'a', refresh_token: 'r', scope: 'openid' }
  await visit(good)
  assert.match(added.fields.Problem, /tick the Gmail box/)
  assert.ok(!added.fields.On)
  assert.equal((await ask()).status, 200)
  assert.equal(air.tables.Inboxes.length, 2)
})

test('removing an inbox also removes the emails HQ kept', async () => {
  assert.equal((await post(inboxApi, { action: 'remove', id: box().id })).status, 200)
  assert.deepEqual([air.tables.Inboxes.length, air.tables.Emails.length], [0, 0])
})
