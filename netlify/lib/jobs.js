// Job check-in: a private link where a partner says what came of each customer. The link is the only key, so it
// shows only that partner's own callers, and every answer is checked against that list.
import { create, list, update } from './airtable.js'
import { configured as callfire, pages, toCall } from './callfire.js'
import { day, shape } from './shape.js'
import { shareOfPrice } from '../../src/lib/billing.js'
import { ASK_DAYS, waitingOn } from '../../src/lib/jobs.js'
import { withPhone } from '../../src/lib/phone.js'

const EMPTY = ['Niches', 'Cities', 'Sites', 'Google Listings', 'Emails', 'Inboxes', 'Activities', 'Revenue Ledger']
export const isKey = (v) => /^[\w-]{32}$/.test(v)

export const activeDeal = (deals, partnerId) => deals.find((r) => r.fields.Partner?.includes(partnerId) && r.fields.Status === 'Active')?.fields
// The share of the job price, as Airtable keeps percents.
export const jobShare = (f) => Math.round(shareOfPrice({ pct: f?.['Commission %'] || 0, base: f?.['Commission From'], margin: (f?.['Assumed Profit %'] || 0) * 100 }) * 1e6) / 1e6

async function open(key) {
  const partners = await list('Partners')
  const partner = isKey(key) && partners.find((r) => r.fields['Check-in Key'] === key && !r.fields.Archived)
  if (!partner) return null
  const [numbers, territories, calls, jobs, deals] = await Promise.all([list('Phone Numbers'), list('Territories'), list('Calls', { sort: 'Call Time', max: 1000 }), list('Opportunities'), list('Agreements')])
  const data = shape({ ...Object.fromEntries(EMPTY.map((t) => [t, []])), Partners: [partner], 'Phone Numbers': numbers, Territories: territories, Calls: calls, Opportunities: jobs, Agreements: deals })
  // Without CallFire the partner can still answer for the calls saved in Airtable.
  const live = callfire() ? await pages('/calls', { inbound: true, intervalBegin: Date.now() - ASK_DAYS * 86_400_000 }).then((r) => r.items.map(toCall), () => []) : []
  const known = withPhone(data, { numbers: [], calls: live })
  // A number can move from one partner to another, so only calls that were surely this partner's are shown.
  return { partner, deal: activeDeal(deals, partner.id), waiting: waitingOn({ ...known, calls: known.calls.filter((c) => c.sure) }, { id: partner.id }) }
}

export async function readCheckIn(key) {
  const found = await open(key)
  return found && { company: found.partner.fields.Company || '', waiting: found.waiting }
}

// answers: [{ id, said: won | lost | open, total }]. A won job without a total is still being worked on.
export async function saveCheckIn(key, answers) {
  const found = await open(key)
  if (!found) return null
  const { partner, deal, waiting } = found
  const said = new Map()
  for (const a of answers) {
    const item = waiting.find((w) => w.id === a?.id)
    if (!item || !['won', 'lost'].includes(a.said)) continue
    const total = a.total === '' || a.total === undefined || a.total === null ? 0 : Number(a.total)
    if (!(total >= 0) || total > 1_000_000) return { error: 'One of the totals does not look right' }
    said.set(a.id, { item, won: a.said === 'won', total: Math.round(total * 100) / 100 })
  }
  const today = day(new Date())
  const fresh = []
  let saved = 0
  for (const { item, won, total } of said.values()) {
    if (item.job && won && !total) continue
    const fields = !won ? { Stage: 'Lost', 'Job Status': 'Not Started' }
      : total ? { Stage: 'Job Done', 'Job Status': 'Done', 'Final Job Value': total, 'Job Date': today, 'Commission %': jobShare(deal), 'Commission Payment': 'Unpaid' }
        : { Stage: 'Booked', 'Job Status': 'In Progress' }
    if (item.job) await update('Opportunities', item.id, fields)
    else fresh.push({ Opportunity: `${item.who} - job from a call`, Pipeline: 'Customer Leads', 'Call ID': item.call, 'Contact Name': item.who, 'Contact Phone': item.who, 'Job Description': `Job from a call on ${day(new Date(item.date))}`, Partner: [partner.id], ...fields })
    saved++
  }
  if (fresh.length) await create('Opportunities', fresh)
  if (saved) await create('Activities', [{ Activity: `Check-in: told you about ${saved} ${saved === 1 ? 'customer' : 'customers'}`, Type: 'Note', Date: new Date().toISOString(), Partner: [partner.id], Done: true }])
  return { saved }
}
