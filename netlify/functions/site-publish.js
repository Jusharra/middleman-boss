// Puts a saved website draft online at Netlify.
//   GET  /api/site-publish              -> is Netlify connected
//   GET  /api/site-publish?deploy=<id>  -> is the newest publish online yet
//   POST /api/site-publish { action: 'connect', token } | { action: 'publish', id, version, replace }
import { AirtableError, configured } from '../lib/airtable.js'
import { getUser } from '../lib/session.js'
import { deployState, publishDraft, readToken, saveToken } from '../lib/siteLive.js'
import { readEmail } from '../lib/siteForms.js'
import { SiteError } from '../lib/siteRepo.js'
import { isDraftId, readDraft, withPhotos } from '../lib/siteStore.js'

export const config = { path: '/api/site-publish' }
const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })

export default async (req) => {
  if (!getUser(req)) return json({ error: 'Sign in to HQ first.' }, 401)
  if (!configured()) return json({ error: 'Airtable is not connected yet.' }, 501)
  const url = new URL(req.url)
  try {
    if (req.method === 'GET') {
      const deploy = url.searchParams.get('deploy')
      if (!deploy) return json({ connected: Boolean(await readToken()), email: await readEmail() })
      if (!/^[a-f0-9]{24}$/i.test(deploy)) return json({ error: 'Unknown publish.' }, 400)
      return json({ state: await deployState(deploy) })
    }
    if (req.method !== 'POST') return json({ error: 'Use GET or POST.' }, 405)
    if (req.headers.get('origin') !== url.origin) return json({ error: 'Publish from HQ.' }, 403)
    const body = await req.json().catch(() => null)
    if (body?.action === 'connect') {
      const token = String(body.token ?? '').trim()
      if (!/^[\w.-]{20,300}$/.test(token)) return json({ error: 'That does not look like a Netlify token. Copy it again.' }, 400)
      await saveToken(token)
      return json({ connected: true })
    }
    if (body?.action !== 'publish' || !isDraftId(body.id)) return json({ error: 'Unknown change.' }, 400)
    const saved = await readDraft(body.id)
    if (!saved || saved.version !== body.version) return json({ error: 'This draft changed on another computer or tab. Open it again from Saved drafts.' }, 409)
    return json(await publishDraft(await withPhotos(saved.draft), { origin: url.origin, replace: body.replace === true }))
  } catch (error) {
    if (error instanceof SiteError) return json({ error: error.message, ...(error.edited && { edited: true }) }, 422)
    console.error('site-publish failed', error.message)
    return json({ error: error instanceof AirtableError ? error.message : 'HQ could not publish this website. Try again in a minute.' }, 502)
  }
}
