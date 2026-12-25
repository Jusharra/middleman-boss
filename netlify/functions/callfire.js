// The site's only door to CallFire. The API login stays here and never reaches the browser.
//   GET  /api/callfire                   -> the account's numbers, their call settings and recent inbound calls
//   GET  /api/callfire?number=5595550110 -> one number with every voice setting, and the audio library
//   GET  /api/callfire?find=local&area=912 -> numbers for sale, also by zip, city, state and digits (or find=tollfree)
//   GET  /api/callfire?wallet=1          -> credit left and what past numbers cost
//   GET  /api/callfire?recording=123     -> one call recording        ?sound=123 -> one library sound
//   GET  /api/callfire?webhooks=1        -> the account's webhooks
//   POST /api/callfire                   -> one change: { action: 'saveVoice' | 'undoVoice' | 'setRenew' | 'buyNumber' | 'speak' | 'addWebhook' | 'removeWebhook', ... }
//   POST /api/callfire?upload=name       -> adds an .mp3 or .wav, sent as the request body, to the audio library
import { getUser } from '../lib/session.js'
import { account, call, configured } from '../lib/callfire.js'
import { addWebhook, line, removeWebhook, restore, saveVoice, setRenew, speak, upload, webhooks } from '../lib/line.js'
import { search, buy, wallet } from '../lib/shop.js'
import { e164, VOICES } from '../../src/lib/voice.js'
import { webAddress } from '../../src/lib/url.js'

export const config = { path: '/api/callfire' }

const MAX_UPLOAD = 4_000_000

const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
const isId = (v) => /^\d{1,20}$/.test(v)
const audio = (res) => new Response(res.body, { headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'private, no-store' } })

const answer = (result) => (result.problem ? json({ error: result.problem.replace(/\.$/, '') }, 400) : json(result))

const reads = {
  number: [(v) => e164(v), 'Unknown number', async (v) => json({ line: await line(e164(v)) })],
  find: [(v) => ['local', 'tollfree'].includes(v), 'Pick local or toll-free', async (type, query) => {
    const text = (k) => (query.get(k) || '').trim()
    return answer(await search({ type, area: text('area'), zip: text('zip'), city: text('city'), state: text('state'), digits: text('digits'), match: text('match') }))
  }],
  wallet: [() => true, '', async () => json(await wallet())],
  recording: [isId, 'Unknown recording', async (v) => audio(await call(`/calls/recordings/${v}.mp3`, {}, 25_000))],
  sound: [isId, 'Unknown audio file', async (v) => audio(await call(`/campaigns/sounds/${v}.mp3`, {}, 25_000))],
  webhooks: [() => true, '', async () => json({ webhooks: await webhooks() })],
}

const actions = {
  saveVoice: ({ number, voice, version, zone }) => (e164(number) ? saveVoice(e164(number), voice, version, zone) : { problem: 'Unknown number' }),
  undoVoice: ({ number, before }) => (e164(number) ? restore(e164(number), before) : { problem: 'Unknown number' }),
  setRenew: ({ number, on }) => (e164(number) && typeof on === 'boolean' ? setRenew(e164(number), on) : { problem: 'Unknown number' }),
  // Spends the account's CallFire credit. The page asks for a yes first.
  buyNumber: ({ number, confirmed }) => (confirmed !== true ? { problem: 'Confirm the purchase first' } : e164(number) ? buy(e164(number)) : { problem: 'Unknown number' }),
  async speak({ text, voice }) {
    if (typeof text !== 'string' || !text.trim() || text.length > 600 || !Object.hasOwn(VOICES, voice)) return { problem: 'Type up to 600 characters and pick a voice' }
    return { id: String((await speak(text, voice)).id) }
  },
  async addWebhook({ name, url }) {
    const address = webAddress(url)
    if (!address?.startsWith('https://')) return { problem: 'Enter a full web address that starts with https://' }
    await addWebhook(String(name || 'Middleman HQ').trim().slice(0, 80), address)
    return { webhooks: await webhooks() }
  },
  async removeWebhook({ id }) {
    if (!isId(id)) return { problem: 'Unknown webhook' }
    await removeWebhook(id)
    return { webhooks: await webhooks() }
  },
}

async function change(req, query) {
  const type = req.headers.get('content-type')?.split(';')[0]
  const name = query.get('upload')
  if (name !== null) {
    if (!['audio/mpeg', 'audio/wav'].includes(type)) return json({ error: 'Upload an .mp3 or .wav file' }, 415)
    const bytes = await req.arrayBuffer()
    if (!bytes.byteLength || bytes.byteLength > MAX_UPLOAD) return json({ error: 'Audio files can be up to 4 MB' }, 413)
    const clean = name.replace(/\.\w+$/, '').replace(/[^\w -]/g, '').trim().slice(0, 60) || 'Upload'
    const made = await upload(clean, bytes, type)
    return json({ sound: { id: String(made.id), name: made.name || clean, seconds: made.lengthInSeconds || 0 } })
  }
  if (type !== 'application/json') return json({ error: 'Send JSON' }, 415)
  const body = await req.json().catch(() => null)
  if (!body || !Object.hasOwn(actions, body.action)) return json({ error: 'Unknown change' }, 400)
  const result = await actions[body.action](body)
  return answer(result)
}

export default async (req) => {
  if (!getUser(req)) return json({ error: 'Not signed in' }, 401)
  if (!['GET', 'POST'].includes(req.method)) return json({ error: 'Use GET or POST' }, 405)
  const query = new URL(req.url).searchParams
  const asked = Object.keys(reads).find((k) => query.has(k))
  if (req.method === 'GET' && asked && !reads[asked][0](query.get(asked))) return json({ error: reads[asked][1] }, 400)
  if (!configured()) return req.method === 'GET' && !asked ? json({ connected: false }) : json({ error: 'CallFire is not connected yet' }, 501)

  try {
    if (req.method === 'POST') return await change(req, query)
    return asked ? await reads[asked][2](query.get(asked), query) : json(await account())
  } catch (e) {
    return json({ error: e.message }, 502)
  }
}
