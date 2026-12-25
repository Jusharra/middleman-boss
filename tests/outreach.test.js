import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import api from '../netlify/functions/airtable.js'
import { logCalls } from '../netlify/lib/calllog.js'
import { sessionCookie } from '../netlify/lib/session.js'
import { shape } from '../netlify/lib/shape.js'
import { gmailLink, pitch, running, toPitch, trialOf, waiting } from '../src/lib/outreach.js'
import { withPhone } from '../src/lib/phone.js'
import { base, fakeAirtable, fakeCallfire, ids } from './fixtures.js'

let air, phone
beforeEach(() => {
  Object.assign(process.env, { GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 's', ADMIN_GITHUB_USERS: 'boss', SESSION_SECRET: 'x'.repeat(32), AIRTABLE_TOKEN: 't', AIRTABLE_BASE_ID: 'b', CALLFIRE_LOGIN: 'me', CALLFIRE_PASSWORD: 'pw' })
  air = fakeAirtable()
  phone = fakeCallfire()
  globalThis.fetch = (url, o) => (String(url).includes('callfire') ? phone : air).handler(url, o)
})
const send = (body) => api(new Request('https://hq.example/api/data', { method: 'POST', headers: { cookie: sessionCookie({ id: 1, login: 'boss' }).split(';')[0], 'content-type': 'application/json' }, body: JSON.stringify(body) }))
const NOW = Date.UTC(2026, 11, 20, 1)
const trial = { action: 'startTrial', number: '(559) 555-0110', territoryName: 'Roadside Assistance - Fresno, CA', company: 'Valley Towing', contact: 'Sam Lee', partnerEmail: 'sam@example.com', partnerPhone: '5595550188', free: '3' }

test('starting a trial sets up the partner, the territory and the number', async () => {
  assert.equal((await send(trial)).status, 200)
  const d = shape(air.tables)
  const t = d.territories.find((x) => x.name === trial.territoryName)
  assert.deepEqual([t.stage, t.partner, t.given, t.sent], ['Live - Free Trial', 'Valley Towing', 3, 0])
  assert.deepEqual([d.partners[1].email, d.partners[1].phone, d.partners[1].stage], ['sam@example.com', '(559) 555-0188', 'Free Trial'])
  assert.equal(air.tables['Phone Numbers'].at(-1).fields.Territory[0], t.id)
  assert.equal(running(d).length, 1)
  // The same number or the same place cannot serve two partners.
  assert.match((await (await send({ ...trial, territoryName: 'Towing - Clovis, CA' })).json()).error, /number is already/)
  assert.match((await (await send({ ...trial, number: '9125550141' })).json()).error, /already has a partner/)
  for (const bad of [{ number: '1' }, { free: 0 }, { free: 2.5 }, { company: '' }, { partnerEmail: 'sam' }, { territoryName: '' }]) assert.equal((await send({ ...trial, ...bad })).status, 400)
})

test('a business already on the list starts its trial from the stage, keeping its details', async () => {
  air.tables.Territories[0].fields.Stage = 'Building'
  Object.assign(air.tables.Partners[0].fields, { Stage: 'Prospect', Email: 'pat@north.example' })
  assert.equal(trialOf(shape(air.tables), { id: ids.partner }), undefined)
  assert.equal((await send({ action: 'startTrial', partnerId: ids.partner, number: '(559) 555-0110', territoryId: ids.terr, territoryName: '', free: '2' })).status, 200)
  const d = shape(air.tables)
  assert.deepEqual([d.partners.length, d.partners[0].stage, d.partners[0].email, trialOf(d, d.partners[0]).given], [1, 'Free Trial', 'pat@north.example', 2])
})

const begin = async () => {
  await send(trial)
  const t = air.tables.Territories.at(-1)
  t.fields['Count Calls From'] = new Date(NOW - 5 * 3_600_000).toISOString()
  return t
}
// Airtable works this out itself in the real base.
const rollup = (t) => { t.fields['Free Calls Used'] = air.tables.Calls.filter((c) => c.fields.Answered && c.fields.Territory.includes(t.id)).length }

test('calls since the trial began are saved once, and only for that number', async () => {
  const t = await begin()
  const before = air.tables.Calls.length
  assert.equal(await logCalls(NOW, 'https://hq.example'), 3)
  assert.equal(await logCalls(NOW, 'https://hq.example'), 0)
  const made = air.tables.Calls.slice(before)
  assert.deepEqual(made.map((c) => c.fields['Call ID']), ['cf1000', 'cf1002', 'cf1004'])
  assert.deepEqual([made[0].fields.Answered, made[0].fields.Duration, made[0].fields['Recording URL'], made[0].fields.Territory], [true, 65, 'https://hq.example/api/callfire?recording=77', [t.id]])
  rollup(t)
  // The page shows each call once, though both places have it.
  const from = await (await import('../netlify/lib/callfire.js')).account(NOW)
  const d = withPhone(shape(air.tables), from)
  assert.equal(d.calls.length, before + 250)
})

test('no trial means no calls are saved', async () => {
  assert.equal(await logCalls(NOW), 0)
  assert.equal(phone.sent.length, 0)
})

test('used-up leads alert, get an email, and move on once sent', async () => {
  const t = await begin()
  await logCalls(NOW)
  rollup(t)
  air.tables.Activities.push({ id: 'rec' + '9'.repeat(14), createdTime: '2026-12-20T00:00:00.000Z', fields: { Activity: `Free calls used up: ${trial.territoryName}`, Type: 'Task' } })
  let d = shape(air.tables)
  const alerts = () => d.notifications.filter((n) => n.title === 'Free leads used up' && n.body.startsWith('Valley Towing'))
  assert.deepEqual([alerts().length, alerts()[0].to], [1, '/outreach'])
  assert.ok(!d.notifications.some((n) => n.title.startsWith('Free calls used up')))
  const item = toPitch(d).find((x) => x.p.company === 'Valley Towing')
  const mail = pitch(item, 'Jay')
  assert.equal(mail.subject, 'Your free roadside assistance leads in Fresno, CA')
  assert.match(mail.body, /^Hi Sam,\n\nWe've now sent Valley Towing 3 free roadside assistance calls in Fresno, CA[\s\S]*Jay$/)
  assert.equal(new URL(gmailLink(item.p.email, mail)).searchParams.get('body'), mail.body)

  assert.equal((await send({ action: 'logOutreach', partnerId: item.p.id, territoryId: t.id, type: 'Email', subject: mail.subject })).status, 200)
  d = shape(air.tables)
  assert.equal(alerts().length, 0)
  assert.equal(waiting(d)[0].p.stage, 'Pitched')
  assert.equal(d.outreach[0].type, 'Email')
  assert.equal(air.tables.Activities.find((a) => a.fields.Type === 'Task' && a.fields.Activity.startsWith('Free')).fields.Done, true)
})

test('a second trial in the same place starts from zero', async () => {
  const t = await begin()
  await logCalls(NOW)
  rollup(t)
  t.fields.Stage = 'Paused'
  await send({ ...trial, company: 'Second Towing', free: '5' })
  const again = shape(air.tables).territories.find((x) => x.id === t.id)
  assert.deepEqual([again.sent, again.given, again.partner], [0, 5, 'Second Towing'])
})
