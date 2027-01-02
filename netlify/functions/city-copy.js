import { getUser } from '../lib/session.js'
import { readCopyRequest, readPlanRequest, writeCityCopy, writeSitePlan, writerProblem } from '../lib/cityCopy.js'

export const config = { path: '/api/city-copy' }
const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })

export default async (req) => {
  if (!getUser(req)) return json({ error: 'Sign in to HQ first.' }, 401)
  if (req.method !== 'POST') return json({ error: 'Use POST.' }, 405)
  if (req.headers.get('origin') !== new URL(req.url).origin) return json({ error: 'Write city pages from HQ.' }, 403)
  // Netlify's AI Gateway sets this key by itself on credit plans; a key added by hand wins.
  if (!process.env.ANTHROPIC_API_KEY) return json({ error: 'The AI writer is not connected. Turn on AI features in Netlify or add ANTHROPIC_API_KEY there. You can still type the copy yourself.' }, 503)
  const body = await req.json().catch(() => null)
  const plan = body?.action === 'plan'
  let request
  try { request = plan ? readPlanRequest(body) : readCopyRequest(body) }
  catch { return json({ error: plan ? 'Choose a niche first.' : 'Choose a city and pages to write first.' }, 400) }
  try { return json(await (plan ? writeSitePlan(request) : writeCityCopy(request))) }
  catch (error) {
    console.error('city-copy failed', error.status || '', error.message)
    return json({ error: writerProblem(error) }, 502)
  }
}
