// The site's only door to CallFire. The API login stays here and never reaches the browser.
//   GET /api/callfire               -> the account's numbers, their call settings and recent inbound calls
//   GET /api/callfire?near=912      -> numbers for sale by area code (3 digits) or ZIP (5 digits)
//   GET /api/callfire?recording=123 -> one call recording
// Read only for now: nothing here can buy a number or change where calls go.
import { getUser } from '../lib/session.js'
import { account, call, configured, place, pretty } from '../lib/callfire.js'

export const config = { path: '/api/callfire' }

const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })

export default async (req) => {
  if (!getUser(req)) return json({ error: 'Not signed in' }, 401)
  if (req.method !== 'GET') return json({ error: 'Use GET' }, 405)
  const query = new URL(req.url).searchParams
  const near = query.get('near')
  const recording = query.get('recording')
  if (near !== null && !/^(\d{3}|\d{5})$/.test(near)) return json({ error: 'Enter a 3-digit area code or a 5-digit ZIP' }, 400)
  if (recording !== null && !/^\d{1,20}$/.test(recording)) return json({ error: 'Unknown recording' }, 400)
  if (!configured()) return near === null && recording === null ? json({ connected: false }) : json({ error: 'CallFire is not connected yet' }, 501)

  try {
    if (recording !== null) {
      const mp3 = await call(`/calls/recordings/${recording}.mp3`, {}, 25_000)
      return new Response(mp3.body, { headers: { 'Content-Type': 'audio/mpeg', 'Cache-Control': 'private, no-store' } })
    }
    if (near !== null) {
      const { items = [] } = await (await call('/numbers/local', { limit: 20, ...(near.length === 3 ? { prefix: `1${near}` } : { zipcode: near }) })).json()
      return json({ numbers: items.map((n) => ({ number: pretty(n.number), city: place(n.region) })) })
    }
    return json(await account())
  } catch (e) {
    return json({ error: e.message }, 502)
  }
}
