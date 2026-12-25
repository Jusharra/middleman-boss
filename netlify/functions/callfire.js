// The site's only door to CallFire. The API login stays here and never reaches the browser.
//   GET /api/callfire              -> { connected, error? } from a real call to the account
//   GET /api/callfire?near=912     -> numbers for sale by area code (3 digits) or ZIP (5 digits)
// Read only for now: leasing and forwarding are added once the login has been checked against the real account.
import { getUser } from '../lib/session.js'

export const config = { path: '/api/callfire' }

const API = 'https://api.callfire.com/v2'
const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })

const call = async (path, query = {}) => {
  const { CALLFIRE_LOGIN: login, CALLFIRE_PASSWORD: password } = process.env
  const res = await fetch(`${API}${path}?${new URLSearchParams(query)}`, {
    headers: { Authorization: `Basic ${Buffer.from(`${login}:${password}`).toString('base64')}` },
    signal: AbortSignal.timeout(8000),
  }).catch(() => null)
  if (!res) throw new Error('CallFire did not answer. Try again in a minute')
  if (res.status === 401 || res.status === 403) throw new Error('CallFire refused the login. Check CALLFIRE_LOGIN and CALLFIRE_PASSWORD in Netlify')
  if (!res.ok) throw new Error('CallFire did not accept that request')
  return res.json()
}

export default async (req) => {
  if (!getUser(req)) return json({ error: 'Not signed in' }, 401)
  if (req.method !== 'GET') return json({ error: 'Use GET' }, 405)
  const near = new URL(req.url).searchParams.get('near')
  if (near !== null && !/^(\d{3}|\d{5})$/.test(near)) return json({ error: 'Enter a 3-digit area code or a 5-digit ZIP' }, 400)
  if (!process.env.CALLFIRE_LOGIN || !process.env.CALLFIRE_PASSWORD) {
    return near === null ? json({ connected: false }) : json({ error: 'CallFire is not connected yet' }, 501)
  }

  try {
    if (near === null) {
      await call('/numbers/leases', { limit: 1 })
      return json({ connected: true })
    }
    const { items = [] } = await call('/numbers/local', { limit: 20, ...(near.length === 3 ? { prefix: `1${near}` } : { zipcode: near }) })
    return json({
      numbers: items.map((n) => ({
        number: n.nationalFormat || n.number,
        city: [n.region?.city, n.region?.state].filter(Boolean).join(' '),
      })),
    })
  } catch (e) {
    return near === null ? json({ connected: false, error: e.message }) : json({ error: e.message }, 502)
  }
}
