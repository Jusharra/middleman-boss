import { getUser } from '../lib/session.js'
import { githubPreviewClient, previewFiles } from '../lib/sitePreview.js'

export const config = { path: '/api/site-preview' }
const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
const maxDraftBytes = 4_000_000

export default async (req) => {
  const user = getUser(req)
  if (!user) return json({ error: 'Sign in to HQ first.' }, 401)
  const { HQ_PREVIEW_GITHUB_REPO: repo, HQ_PREVIEW_GITHUB_TOKEN: token, HQ_PREVIEW_NETLIFY_SITE: netlifySite } = process.env
  if (!/^[\w.-]+\/[\w.-]+$/.test(repo || '') || !token || !/^[a-z0-9][a-z0-9-]{0,62}$/.test(netlifySite || '')) {
    return json({ error: 'Connect the private preview repository and its Netlify project before generating a preview.' }, 503)
  }
  const url = new URL(req.url)
  const client = githubPreviewClient({ repo, token, netlifySite })
  if (req.method === 'GET') {
    const number = url.searchParams.get('number')
    if (!/^[1-9]\d{0,9}$/.test(number || '')) return json({ error: 'Choose a valid preview.' }, 400)
    try { return json(await client.status(Number(number))) }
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
  try { return json({ ...await client.create(draft, user.id, output), state: 'building' }, 202) }
  catch (error) { return json({ error: error.message }, 502) }
}
