// The page behind a partner's check-in link. It needs no sign-in: the long random key in the link is what lets them in.
//   POST /api/checkin { key }           -> whose link it is and which customers need an answer
//   POST /api/checkin { key, answers }  -> saves the answers
import { AirtableError, configured } from '../lib/airtable.js'
import { isKey, readCheckIn, saveCheckIn } from '../lib/jobs.js'

export const config = { path: '/api/checkin' }

const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
const GONE = "This link doesn't work any more. Ask for a new one"

export default async (req) => {
  if (!configured()) return json({ error: 'Not set up yet' }, 501)
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)
  if (!req.headers.get('content-type')?.startsWith('application/json')) return json({ error: 'Send JSON' }, 415)
  const raw = await req.text()
  let body = null
  try { if (raw.length <= 20_000) body = JSON.parse(raw) } catch { /* Answered below. */ }
  if (!isKey(body?.key)) return json({ error: GONE }, 404)
  if (body.answers !== undefined && (!Array.isArray(body.answers) || body.answers.length > 50)) return json({ error: 'Reload the page and try again' }, 400)
  try {
    const out = body.answers ? await saveCheckIn(body.key, body.answers) : await readCheckIn(body.key)
    if (!out) return json({ error: GONE }, 404)
    return out.error ? json(out, 400) : json(out)
  } catch (e) {
    if (e instanceof AirtableError) return json({ error: 'Could not reach the list. Try again in a minute' }, 502)
    throw e
  }
}
