// The site's only door to CallFire. The API login stays here and never reaches the browser.
//   GET  /api/callfire                   -> the account's numbers, their call settings and recent inbound calls
//   GET  /api/callfire?number=5595550110 -> one number with every voice setting, and the audio library
//   GET  /api/callfire?near=912          -> numbers for sale by area code (3 digits) or ZIP (5 digits)
//   GET  /api/callfire?recording=123     -> one call recording        ?sound=123 -> one library sound
//   GET  /api/callfire?webhooks=1        -> the account's webhooks
//   POST /api/callfire                   -> one change: { action: 'saveVoice' | 'undoVoice' | 'setRenew' | 'speak' | 'addWebhook' | 'removeWebhook', ... }
//   POST /api/callfire?upload=name       -> adds an .mp3 or .wav, sent as the request body, to the audio library
// Nothing here can buy a number.
import { getUser } from '../lib/session.js'
import { account, call, configured, place } from '../lib/callfire.js'
import { addWebhook, line, removeWebhook, restore, saveVoice, setRenew, speak, upload, webhooks } from '../lib/line.js'
import { e164, pretty, VOICES } from '../../src/lib/voice.js'
import { webAddress } from '../../src/lib/url.js'

export const config = { path: '/api/callfire' }

const MAX_UPLOAD = 4_000_000

const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
const isId = (v) => /^\d{1,20}$/.test(v)
const audio = (res) => new Response(res.body, { headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'private, no-store' } })

const reads = {
  number: [(v) => e164(v), 'Unknown number', async (v) => json({ line: await line(e164(v)) })],
  near: [(v) => /^(\d{3}|\d{5})$/.test(v), 'Enter a 3-digit area code or a 5-digit ZIP', async (v) => {
    const { items = [] } = await (await call('/numbers/local', { limit: 20, ...(v.length === 3 ? { prefix: `1${v}` } : { zipcode: v }) })).json()
    return json({ numbers: items.map((n) => ({ number: pretty(n.number), city: place(n.region) })) })
  }],
  recording: [isId, 'Unknown recording', async (v) => audio(await call(`/calls/recordings/${v}.mp3`, {}, 25_000))],
  sound: [isId, 'Unknown audio file', async (v) => audio(await call(`/campaigns/sounds/${v}.mp3`, {}, 25_000))],
  webhooks: [() => true, '', async () => json({ webhooks: await webhooks() })],
}

const actions = {
  saveVoice: ({ number, voice, version }) => (e164(number) ? saveVoice(e164(number), voice, version) : { problem: 'Unknown number' }),
  undoVoice: ({ number, before }) => (e164(number) ? restore(e164(number), before) : { problem: 'Unknown number' }),
  setRenew: ({ number, on }) => (e164(number) && typeof on === 'boolean' ? setRenew(e164(number), on) : { problem: 'Unknown number' }),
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
  return result.problem ? json({ error: result.problem.replace(/\.$/, '') }, 400) : json(result)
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
    return asked ? await reads[asked][2](query.get(asked)) : json(await account())
  } catch (e) {
    return json({ error: e.message }, 502)
  }
}
