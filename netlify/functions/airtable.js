// The site's only door to Airtable. The token stays here and never reaches the browser.
// Refuses every request unless it carries a valid GitHub sign-in (see auth.js).
//   GET  /api/data  -> everything the pages show
//   POST /api/data  -> one change: { action: 'moveLead' | 'addLeads' | 'assignNumber' | 'saveSite' | 'deleteSite', ... }
import { getUser } from '../lib/session.js'
import { AirtableError, configured, create, list, remove, update } from '../lib/airtable.js'
import { shape } from '../lib/shape.js'
import { LEAD_STAGES, SITE_STATUSES } from '../../src/lib/stages.js'
import { webAddress } from '../../src/lib/url.js'
import { e164, pretty } from '../../src/lib/voice.js'

export const config = { path: '/api/data' }

const TABLES = ['Niches', 'Cities', 'Sites', 'Territories', 'Partners', 'Agreements', 'Opportunities', 'Phone Numbers', 'Activities', 'Revenue Ledger']
const MAX_CALLS = 1000
const MAX_IMPORT = 200

const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
const isId = (v) => /^rec[A-Za-z0-9]{14}$/.test(v)
const text = (v, max = 200) => String(v ?? '').trim().slice(0, max)

const actions = {
  async moveLead({ id, stage }) {
    if (!isId(id) || !LEAD_STAGES.includes(stage)) return 'Unknown lead or stage'
    await update('Opportunities', id, { Stage: stage })
  },

  async addLeads({ rows }) {
    if (!Array.isArray(rows) || !rows.length) return 'That file has no leads in it'
    if (rows.length > MAX_IMPORT) return `Import up to ${MAX_IMPORT} leads at a time`
    await create('Opportunities', rows.map((r) => {
      const name = text(r.name) || 'Imported lead'
      const service = text(r.service)
      const value = Number(r.value)
      return {
        Opportunity: service ? `${name} - ${service}` : name,
        Pipeline: 'Customer Leads',
        Stage: LEAD_STAGES.includes(r.stage) ? r.stage : 'New Lead',
        'Contact Name': name,
        ...(service && { Service: service }),
        ...(text(r.phone) && { 'Contact Phone': text(r.phone, 40) }),
        ...(text(r.email) && { 'Contact Email': text(r.email) }),
        ...(value > 0 && { Value: value }),
        ...(text(r.city) && { Notes: `City: ${text(r.city).replace(/\s+/g, ' ')}` }),
      }
    }))
  },

  // Adds a website, or edits the one with this id.
  async saveSite({ id, name, url, repo, status, note, counts }) {
    const site = text(name)
    const address = webAddress(url)
    const code = webAddress(repo)
    if (id && !isId(id)) return 'Unknown website'
    if (!site) return 'Give the website a name'
    if (text(url) && !address) return 'That web address does not look right'
    if (text(repo) && !code) return 'That GitHub link does not look right'
    if (!SITE_STATUSES.includes(status) && !(id && status === 'Not set')) return 'Unknown status'

    const sites = await list('Sites')
    const now = sites.find((r) => r.id === id)?.fields
    if (id && !now) return 'That website is no longer on the list'
    const same = (f) => f['Site Name']?.trim().toLowerCase() === site.toLowerCase() || (address && [f['Custom Domain'], f['Netlify URL']].some((u) => u && webAddress(u) === address))
    if (sites.some((r) => r.id !== id && same(r.fields))) return 'That website is already on the list'

    const fields = {
      'Site Name': site,
      'GitHub Repo': code || null,
      ...(status !== 'Not set' && { Status: status }),
      Notes: text(note, 5000),
      'Outside The 10': counts === false,
    }
    // The pages show the custom domain first, so a new Netlify address has to replace it. An unchanged address is left alone.
    if (address !== webAddress(now?.['Custom Domain'] || now?.['Netlify URL'])) {
      const netlify = address && new URL(address).hostname.endsWith('.netlify.app')
      fields['Custom Domain'] = netlify ? null : address || null
      if (netlify || !address) fields['Netlify URL'] = address || null
    }
    await (id ? update('Sites', id, fields) : create('Sites', [fields]))
  },

  async deleteSite({ id }) {
    if (!isId(id)) return 'Unknown website'
    await remove('Sites', id)
  },

  // Says which website and partner a number belongs to. A number that only CallFire knows (no id) gets its Airtable record here.
  async assignNumber({ id, number, siteId, partnerId, status, forwardTo, whisper }) {
    if ((id && !isId(id)) || (partnerId && !isId(partnerId)) || (siteId && !isId(siteId))) return 'Unknown number, website or partner'
    const phone = e164(number)
    if (!id && !phone) return 'Unknown number'
    const assigned = ['Assigned - Trial', 'Assigned - Paid'].includes(status)
    const fields = {
      Partner: partnerId ? [partnerId] : [],
      Status: status === 'Retired' ? 'Retired' : partnerId ? (assigned ? status : 'Assigned - Trial') : 'Available',
      ...(siteId !== undefined && { Site: siteId ? [siteId] : [] }),
      ...(forwardTo !== undefined && { 'Forwards To': text(forwardTo, 40) }),
      ...(whisper !== undefined && { 'Whisper Message': text(whisper, 500) }),
    }
    if (id) return void (await update('Phone Numbers', id, fields))
    const there = (await list('Phone Numbers')).find((r) => e164(r.fields['Tracking Number']) === phone)
    await (there ? update('Phone Numbers', there.id, fields) : create('Phone Numbers', [{ 'Tracking Number': pretty(phone), Provider: 'CallFire', ...fields }]))
  },
}

export default async (req) => {
  if (!getUser(req)) return json({ error: 'Not signed in' }, 401)
  if (!configured()) return json({ error: 'Airtable is not connected yet' }, 501)

  try {
    if (req.method === 'GET') {
      const [calls, ...rest] = await Promise.all([list('Calls', { sort: 'Call Time', max: MAX_CALLS }), ...TABLES.map((t) => list(t))])
      return json(shape({ Calls: calls, ...Object.fromEntries(TABLES.map((t, i) => [t, rest[i]])) }))
    }
    if (req.method !== 'POST') return json({ error: 'Use GET or POST' }, 405)
    if (!req.headers.get('content-type')?.startsWith('application/json')) return json({ error: 'Send JSON' }, 415)

    const body = await req.json().catch(() => null)
    if (!body || !Object.hasOwn(actions, body.action)) return json({ error: 'Unknown change' }, 400)
    const problem = await actions[body.action](body)
    return problem ? json({ error: problem }, 400) : json({ ok: true })
  } catch (e) {
    if (!(e instanceof AirtableError)) throw e
    const partly = e.made ? `. ${e.made} leads were added before it stopped` : ''
    return json({ error: e.message + partly }, 502)
  }
}
