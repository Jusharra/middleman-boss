// Server-side proxy to Airtable. The token never reaches the browser.
// GET /.netlify/functions/airtable?table=Calls
// Refuses every request unless it carries a valid GitHub sign-in (see auth.js).
import { getUser } from '../lib/session.js'

const BASE = process.env.AIRTABLE_BASE_ID

export default async (req) => {
  if (!getUser(req)) return Response.json({ error: 'Not signed in' }, { status: 401 })
  const token = process.env.AIRTABLE_TOKEN
  if (!token || !BASE) return Response.json({ error: 'Airtable is not configured' }, { status: 501 })

  const table = new URL(req.url).searchParams.get('table')
  const allowed = ['Niches', 'Cities', 'Sites', 'Territories', 'Partners', 'Opportunities', 'Calls', 'Phone Numbers', 'Revenue Ledger', 'Payouts', 'Google Listings', 'Keywords', 'Backlinks', 'Rank History', 'Activities']
  if (!allowed.includes(table)) return Response.json({ error: 'Unknown table' }, { status: 400 })

  const records = []
  let offset
  do {
    const u = new URL(`https://api.airtable.com/v0/${BASE}/${encodeURIComponent(table)}`)
    if (offset) u.searchParams.set('offset', offset)
    const res = await fetch(u, { headers: { Authorization: `Bearer ${token}` } })
    if (!res.ok) return Response.json({ error: 'Airtable error', status: res.status }, { status: 502 })
    const j = await res.json()
    records.push(...j.records)
    offset = j.offset
  } while (offset)
  return Response.json({ records })
}
