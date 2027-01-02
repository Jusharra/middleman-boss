// Website drafts, saved in HQ so they open on any computer.
//   GET  /api/site-drafts             -> the list
//   GET  /api/site-drafts?id=...      -> one draft, with references in place of its photos
//   GET  /api/site-drafts?photo=...   -> one photo
//   POST /api/site-drafts { action: 'save' | 'photo' | 'delete', ... }
import { AirtableError, configured } from '../lib/airtable.js'
import { getUser } from '../lib/session.js'
import { deleteDraft, draftRows, isDraftId, listDraft, readDraft, readPhoto, saveDraft, savePhoto, shapeDraft, StoreError } from '../lib/siteStore.js'

export const config = { path: '/api/site-drafts' }
const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })

export default async (req) => {
  if (!getUser(req)) return json({ error: 'Sign in to HQ first.' }, 401)
  if (!configured()) return json({ error: 'Airtable is not connected yet.' }, 501)
  const url = new URL(req.url)
  try {
    if (req.method === 'GET') {
      const photo = url.searchParams.get('photo')
      if (photo) {
        const data = await readPhoto(photo)
        return data ? json({ data }) : json({ error: 'That photo is gone.' }, 404)
      }
      const id = url.searchParams.get('id')
      if (!id) return json({ drafts: (await draftRows()).map(shapeDraft).sort((a, b) => b.saved.localeCompare(a.saved)) })
      const found = isDraftId(id) && await readDraft(id)
      return found ? json(found) : json({ error: 'HQ has no saved copy of this draft.' }, 404)
    }
    if (req.method !== 'POST') return json({ error: 'Use GET or POST.' }, 405)
    if (req.headers.get('origin') !== url.origin) return json({ error: 'Save drafts from HQ.' }, 403)
    const body = await req.json().catch(() => null)
    if (body?.action === 'photo') return json({ ref: await savePhoto(body.data) })
    if (body?.action === 'save') {
      const version = await saveDraft(body.draft, body.version)
      // The list is refreshed when something it shows has changed, which keeps Airtable requests low.
      if (body.list) await listDraft(body.draft)
      return json({ version })
    }
    if (body?.action === 'delete' && isDraftId(body.id)) return json({ ok: true, ...await deleteDraft(body.id) })
    return json({ error: 'Unknown change.' }, 400)
  } catch (error) {
    if (error instanceof StoreError) return json({ error: error.message, ...(error.conflict && { conflict: true }) }, error.conflict ? 409 : 422)
    console.error('site-drafts failed', error.message)
    return json({ error: error instanceof AirtableError ? error.message : 'HQ could not reach its draft storage. Try again in a minute.' }, 502)
  }
}
