// Finds a business on Google and its reviews, so the real ones can be chosen for a website. Uses the SerpApi key from Rankings.
//   GET /api/google-reviews?name=Heros Plumbing Fresno -> businesses with that name (1 search)
//   GET /api/google-reviews?place=<id>                 -> its rating and reviews (1 search)
import { AirtableError, configured } from '../lib/airtable.js'
import { readKey } from '../lib/rankings.js'
import { findPlaces, placeReviews, SerpError } from '../lib/serp.js'
import { getUser } from '../lib/session.js'

export const config = { path: '/api/google-reviews' }
const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })

export default async (req) => {
  if (!getUser(req)) return json({ error: 'Sign in to HQ first.' }, 401)
  if (req.method !== 'GET') return json({ error: 'Use GET.' }, 405)
  if (!configured()) return json({ error: 'Airtable is not connected yet.' }, 501)
  const params = new URL(req.url).searchParams
  const name = (params.get('name') || '').trim().slice(0, 160)
  const place = params.get('place') || ''
  if (!name && !/^0x[\da-f]+:0x[\da-f]+$/i.test(place)) return json({ error: 'Type the business name and its city.' }, 400)
  try {
    const key = await readKey()
    if (!key) return json({ error: 'Connect SerpApi on the Rankings page first.' }, 503)
    return json(place ? await placeReviews(key, place) : { places: await findPlaces(key, name) })
  } catch (error) {
    if (error instanceof SerpError || error instanceof AirtableError) return json({ error: error.message }, 502)
    console.error('google-reviews failed', error.message)
    return json({ error: 'HQ could not read Google. Try again in a minute.' }, 502)
  }
}
