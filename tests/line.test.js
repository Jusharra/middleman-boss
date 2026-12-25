import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import api from '../netlify/functions/callfire.js'
import { sessionCookie } from '../netlify/lib/session.js'
import { changes, zoneName, emptyVoice, flow, fromDialplan, parseXml, problemsWith, readConfig, toDialplan } from '../src/lib/voice.js'
import { fakeCallfire } from './fixtures.js'

const LINE = '(559) 555-0110'
let fake
beforeEach(() => {
  Object.assign(process.env, { GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 's', ADMIN_GITHUB_USERS: 'boss', SESSION_SECRET: 'x'.repeat(32), CALLFIRE_LOGIN: 'me', CALLFIRE_PASSWORD: 'pw' })
  fake = fakeCallfire()
  globalThis.fetch = fake.handler
})
const cookie = () => sessionCookie({ id: 1, login: 'boss' }).split(';')[0]
const send = (body, headers = {}, query = '') => api(new Request(`https://hq.example/api/callfire${query}`, { method: 'POST', headers: { cookie: cookie(), 'content-type': 'application/json', ...headers }, body: typeof body === 'object' && !(body instanceof Uint8Array) ? JSON.stringify(body) : body }))
const open = async () => (await (await api(new Request('https://hq.example/api/callfire?number=5595550110', { headers: { cookie: cookie() } }))).json()).line
const writes = () => fake.sent.filter((s) => s.method !== 'GET')

const say = (text) => ({ kind: 'text', text, voice: 'FEMALE1', soundId: '' })
const menu = () => ({
  ...emptyVoice(), menu: true, greeting: say('Tires & <tows>, "press" 1'), whisper: say('Lead from "BTA"'), recorded: true,
  options: [{ key: '1', label: 'Tow', to: '(559) 555-0199' }, { key: '2', label: '', to: '(559) 555-0177' }],
})

test('changing a line needs a sign-in and JSON', async () => {
  assert.equal((await send({ action: 'setRenew', number: LINE, on: false }, { cookie: '' })).status, 401)
  assert.equal((await send('{}', { 'content-type': 'text/plain' })).status, 415)
  assert.equal((await send({ action: 'constructor' })).status, 400)
  assert.equal(writes().length, 0)
})

test('a line opens with its settings and audio names', async () => {
  const l = await open()
  assert.deepEqual(l.voice.forwardTo, ['(559) 555-0199'])
  assert.deepEqual([l.voice.whisper.kind, l.voice.whisper.name, l.voice.recorded, l.custom], ['sound', 'Lead whisper', true, ''])
})

test('saving forwarding makes the speech, keeps what the page does not edit, and can be undone', async () => {
  const schedule = { daysOfWeek: ['MONDAY'], timeZone: 'America/Los_Angeles' }
  fake.configs[0].callTrackingConfig.weeklySchedule = schedule
  const original = structuredClone(fake.configs[0])
  const l = await open()
  const voice = { ...l.voice, forwardTo: ['559-555-0142'], greeting: say('Hello'), whisper: { ...l.voice.whisper, kind: 'none' } }
  const res = await (await send({ action: 'saveVoice', number: LINE, voice, version: l.version })).json()
  assert.equal(res.matches, true)
  assert.deepEqual(fake.configs[0].callTrackingConfig, { transferNumbers: ['15595550142'], screen: false, recorded: true, voicemail: false, weeklySchedule: schedule, introSoundId: 101 })
  assert.equal(res.line.voice.greeting.name, 'Hello')
  assert.equal((await send({ action: 'undoVoice', number: LINE, before: res.before })).status, 200)
  assert.deepEqual(fake.configs[0], original)
  assert.equal((await send({ action: 'undoVoice', number: '7015550199', before: res.before })).status, 400)
})

test('a weekly schedule whose time zone CallFire refuses can still be saved, and undone', async () => {
  const strict = async (url, o) => {
    const plan = o.method === 'PUT' && JSON.parse(o.body).callTrackingConfig?.weeklySchedule
    return plan && !String(plan.timeZone).startsWith('America/') ? Response.json({ message: 'unknown timezone' }, { status: 400 }) : fake.handler(url, o)
  }
  const hours = { daysOfWeek: ['MONDAY', 'FRIDAY'], startTimeOfDay: { hour: 8, minute: 0 }, stopTimeOfDay: { hour: 17, minute: 30 } }
  const save = async (l, extra) => (await send({ action: 'saveVoice', number: LINE, voice: { ...l.voice, screen: !l.voice.screen }, version: l.version, ...extra })).json()
  const now = () => fake.configs[0].callTrackingConfig
  globalThis.fetch = strict

  now().weeklySchedule = { ...hours, timeZone: 'Pacific' }
  assert.equal((await save(await open())).matches, true)
  assert.deepEqual(now().weeklySchedule, { ...hours, timeZone: 'America/Los_Angeles' })

  now().weeklySchedule = { ...hours }
  const l = await open()
  assert.deepEqual([l.schedule.zone, l.schedule.words], ['', 'Mon, Fri, 8:00 AM to 5:30 PM'])
  assert.match((await save(l)).error, /pick the time zone/)
  const res = await save(l, { zone: 'America/Denver' })
  assert.equal(now().weeklySchedule.timeZone, 'America/Denver')
  assert.equal((await send({ action: 'undoVoice', number: LINE, before: res.before })).status, 200)
  assert.deepEqual([now().screen, now().weeklySchedule.timeZone], [l.voice.screen, 'America/Denver'])

  now().weeklySchedule = { daysOfWeek: [], timeZone: '' }
  assert.equal((await save(await open())).matches, true)
  assert.equal('weeklySchedule' in now(), false)
  assert.match((await (async () => { now().weeklySchedule = { ...hours, timeZone: 'Asia/Tokyo' }; return save(await open()) })()).error, /pick a different one/)
})

test('time zone names', () => {
  assert.deepEqual(['PST', 'PST8PDT', 'US/Pacific', 'Pacific Standard Time', 'ET', 'America/Boise', 'Mars/Base', '-08:00', null].map(zoneName),
    [...Array(4).fill('America/Los_Angeles'), 'America/New_York', 'America/Boise', '', '', ''])
})

test('a stale page or a broken setup never reaches CallFire', async () => {
  const l = await open()
  fake.configs[0].callTrackingConfig.screen = true
  assert.match((await (await send({ action: 'saveVoice', number: LINE, voice: l.voice, version: l.version })).json()).error, /changed in CallFire/)
  const { version } = await open()
  for (const bad of [{ forwardTo: [] }, { forwardTo: ['911'] }, { forwardTo: [LINE] }, { menu: true }, { greeting: say(' ') }]) {
    assert.equal((await send({ action: 'saveVoice', number: LINE, voice: { ...l.voice, ...bad }, version })).status, 400)
  }
  assert.equal((await send({ action: 'saveVoice', number: LINE, version })).status, 400)
  assert.equal(writes().length, 0)
})

test('CallFire ignoring part of a save is reported', async () => {
  const l = await open()
  globalThis.fetch = async (url, o) => (o.method === 'PUT' ? new Response(null) : fake.handler(url, o))
  const res = await (await send({ action: 'saveVoice', number: LINE, voice: { ...l.voice, screen: true }, version: l.version })).json()
  assert.equal(res.matches, false)
})

test('a keypad menu survives the trip to CallFire and back', async () => {
  const l = await open()
  for (const extra of [{}, { fallback: 'repeat' }, { fallback: 'forward', fallbackTo: '(559) 555-0188' }, { greeting: { kind: 'sound', text: '', voice: 'FEMALE1', soundId: '9' }, whisper: emptyVoice().whisper, recorded: false }]) {
    const v = { ...menu(), ...extra }
    assert.deepEqual(problemsWith(v, LINE), [])
    assert.deepEqual(fromDialplan(toDialplan(v)), v)
  }
  const res = await (await send({ action: 'saveVoice', number: LINE, voice: menu(), version: l.version })).json()
  assert.equal(res.matches, true)
  assert.equal(fake.configs[0].configType, 'IVR')
  const [tow] = parseXml(fake.configs[0].ivrInboundConfig.dialplanXml).kids.find((k) => k.tag === 'menu').kids.filter((k) => k.tag === 'keypress')
  assert.deepEqual([tow.attrs.pressed, tow.kids[0].text, tow.kids[0].attrs['whisper-tts']], ['1', '15595550199', 'Lead from "BTA"'])
})

test('a menu built in CallFire is shown as custom, not guessed at', () => {
  const xml = '<dialplan name="Root"><menu maxDigits="10"><play type="tts">Pin</play><keypress pressed="1"><transfer>15595550199</transfer></keypress></menu></dialplan>'
  const { voice, custom } = readConfig({ configType: 'IVR', ivrInboundConfig: { dialplanXml: xml } })
  assert.equal(custom, xml)
  assert.equal(voice.options[0].to, '(559) 555-0199')
  assert.equal(readConfig({ configType: 'IVR', ivrInboundConfig: { dialplanXml: '<oops' } }).custom, '<oops')
})

test('problems and changes are in plain words', () => {
  const v = { ...menu(), options: [{ key: '1', label: 'Tow', to: '' }, { key: '1', label: '', to: '5595550177' }] }
  assert.deepEqual(problemsWith(v, LINE), ['Each menu option needs its own key.', 'Key 1 needs a 10-digit US phone number.'])
  assert.deepEqual(flow(menu(), LINE).map(([id]) => id), ['start', 'greeting', 'record', 'menu', 'fallback', 'whisper', 'connect'])
  const before = { ...emptyVoice(), forwardTo: ['5595550199'] }
  assert.deepEqual(changes(before, { ...before, recorded: true }, LINE), [{ title: 'Recording', from: 'Off', to: 'The call is recorded.' }])
})

test('releasing turns off renewal and can be reversed', async () => {
  for (const on of [false, true]) {
    const res = await (await send({ action: 'setRenew', number: LINE, on })).json()
    assert.deepEqual([res.matches, res.line.autoRenew], [true, on])
  }
  assert.deepEqual(writes()[0].body, { number: '15595550110', autoRenew: false })
  assert.equal((await send({ action: 'setRenew', number: LINE })).status, 400)
})

test('audio uploads and typed previews', async () => {
  const up = (type, bytes) => send(bytes, { 'content-type': type }, '?upload=My%20greeting.mp3')
  assert.equal((await (await up('audio/mpeg', new Uint8Array(10))).json()).sound.name, 'My greeting')
  assert.equal((await up('text/html', new Uint8Array(10))).status, 415)
  assert.equal((await up('audio/mpeg', new Uint8Array(4_000_001))).status, 413)
  assert.equal((await (await send({ action: 'speak', text: 'Hi', voice: 'MALE1' })).json()).id, '102')
  assert.equal((await send({ action: 'speak', text: 'Hi', voice: 'toString' })).status, 400)
})

test('webhooks are added and removed', async () => {
  assert.equal((await send({ action: 'addWebhook', url: 'http://a.example' })).status, 400)
  const { webhooks } = await (await send({ action: 'addWebhook', name: 'Log', url: 'https://a.example/x' })).json()
  assert.deepEqual([webhooks[0].name, webhooks[0].url, webhooks[0].resource], ['Log', 'https://a.example/x', 'InboundCall'])
  assert.deepEqual(await (await send({ action: 'removeWebhook', id: webhooks[0].id })).json(), { webhooks: [] })
})
