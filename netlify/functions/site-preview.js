import { getUser } from '../lib/session.js'
import { netlifyPreviewClient, previewFiles } from '../lib/sitePreview.js'

export const config = { path: '/api/site-preview' }
const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
const maxDraftBytes = 4_000_000

export default async (req) => {
  const user = getUser(req)
  if (!user) return json({ error: 'Sign in to HQ first.' }, 401)
  const { HQ_PREVIEW_NETLIFY_SITE_ID: siteId, HQ_PREVIEW_NETLIFY_TOKEN: token } = process.env
  if (!/^[a-f0-9]{8}(?:-[a-f0-9]{4}){3}-[a-f0-9]{12}$/i.test(siteId || '') || !token) {
    return json({ error: 'Connect the Netlify preview project before generating a preview.' }, 503)
  }
  const url = new URL(req.url)
  const client = netlifyPreviewClient({ siteId, token })
  if (req.method === 'GET') {
    const id = url.searchParams.get('id')
    if (!/^[a-f0-9]{24}$/i.test(id || '')) return json({ error: 'Choose a valid preview.' }, 400)
    try { return json(await client.status(id)) }
    catch (error) { return json({ error: error.message }, 502) }
  }
  if (req.method !== 'POST') return json({ error: 'Use GET or POST.' }, 405)
  if (req.headers.get('origin') !== url.origin) return json({ error: 'Generate the preview from HQ.' }, 403)
  if (!req.headers.get('content-type')?.startsWith('application/json')) return json({ error: 'Send a JSON draft.' }, 415)
  if (Number(req.headers.get('content-length')) > maxDraftBytes) return json({ error: 'This draft is too large. Reduce the size of its images and retry.' }, 413)
  const body = await req.text()
  if (Buffer.byteLength(body) > maxDraftBytes) return json({ error: 'This draft is too large. Reduce the size of its images and retry.' }, 413)
  let draft
  let output
  try {
    draft = JSON.parse(body)
    if (typeof draft?.id !== 'string' || !draft.id || draft.id.length > 120) throw new Error('Save a valid website draft first.')
    output = previewFiles(draft)
  } catch (error) {
    return json({ error: error instanceof TypeError ? 'The website draft is incomplete.' : error.message }, 400)
  }
  try { return json(await client.create(draft, output), 202) }
  catch (error) { return json({ error: error.message }, 502) }
}
