// Settings for website form requests.
//   GET  /api/site-forms -> each website's status, its address, and the Outreach inbox that fits it
//   POST /api/site-forms { action: 'set', site, email }
import { AirtableError, configured } from '../lib/airtable.js'
import { getUser } from '../lib/session.js'
import { formsOverview, isEmail, setRequests } from '../lib/siteForms.js'
import { client, readToken } from '../lib/siteLive.js'
import { SiteError } from '../lib/siteRepo.js'

export const config = { path: '/api/site-forms' }
const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })

export default async (req) => {
  if (!getUser(req)) return json({ error: 'Sign in to HQ first.' }, 401)
  if (!configured()) return json({ error: 'Airtable is not connected yet.' }, 501)
  const url = new URL(req.url)
  try {
    const connected = Boolean(await readToken())
    if (req.method === 'GET') return json({ connected, sites: connected ? await formsOverview(await client()) : [] })
    if (req.method !== 'POST') return json({ error: 'Use GET or POST.' }, 405)
    if (req.headers.get('origin') !== url.origin) return json({ error: 'Change this from HQ.' }, 403)
    const body = await req.json().catch(() => null)
    if (body?.action === 'set' && /^rec[A-Za-z0-9]{14}$/.test(body.site)) {
      const email = String(body.email ?? '').trim()
      if (email && !isEmail(email)) return json({ error: 'Type a full email address.' }, 400)
      return json(await setRequests(await client(), body.site, email, url.origin))
    }
    return json({ error: 'Unknown change.' }, 400)
  } catch (error) {
    if (error instanceof SiteError) return json({ error: error.message }, 422)
    console.error('site-forms failed', error.status || '', error.message)
    return json({ error: error instanceof AirtableError ? error.message : 'HQ could not reach Netlify. Try again in a minute.' }, 502)
  }
}
