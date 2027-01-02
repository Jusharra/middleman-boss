// Netlify calls this for each verified form request on your websites. It becomes a new lead in Clients.
import { addLead, keyFits } from '../lib/siteForms.js'
import { SiteError } from '../lib/siteRepo.js'

export const config = { path: '/api/form-lead', method: 'POST' }

export default async (req) => {
  const url = new URL(req.url)
  const site = url.searchParams.get('site') || ''
  if (req.method !== 'POST' || !keyFits(site, url.searchParams.get('key') || '')) return Response.json({ error: 'Not allowed.' }, { status: 403 })
  const text = await req.text()
  let body = null
  try { if (text.length <= 200_000) body = JSON.parse(text) } catch { /* Answered below. */ }
  if (!body) return Response.json({ error: 'Not a form request.' }, { status: 400 })
  try {
    return Response.json({ added: await addLead(site, body) })
  } catch (error) {
    if (error instanceof SiteError) return Response.json({ error: error.message }, { status: 400 })
    console.error('form-lead failed', error.message)
    return Response.json({ error: 'HQ could not save this request.' }, { status: 502 })
  }
}
