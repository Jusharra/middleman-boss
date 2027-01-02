import { EMAIL_STATUSES, FOLLOW_UP_DAYS, KINDS } from '../../src/lib/inbox.js'
import { CRITERIA, statusOf } from '../../src/lib/niches.js'
import { webAddress } from '../../src/lib/url.js'
import { MODELS, NEW_DEAL } from '../../src/lib/billing.js'
import { ownerAt } from '../../src/lib/phone.js'
import { toPitch, USED_UP } from '../../src/lib/outreach.js'

// Turns raw Airtable records into the shapes the pages use. Pure, so it is easy to test.
const TZ = 'America/Los_Angeles'
export const day = (d) => new Intl.DateTimeFormat('en-CA', { timeZone: TZ }).format(d)
const sum = (rows, f) => rows.reduce((s, x) => s + (f(x) || 0), 0)
const pct = (v) => Math.round((v || 0) * 10000) / 100

const FINISHED = ['Job Done', 'Won', 'Paid']

const dealOf = (f) => {
  const type = Object.keys(MODELS).find((k) => MODELS[k] === f?.Model)
  if (!type) return null
  return {
    type, fee: f['Per-Call Fee'] || 0, pct: pct(f['Commission %']), base: f['Commission From'] === 'profit' ? 'profit' : 'price', margin: f['Assumed Profit %'] ? pct(f['Assumed Profit %']) : NEW_DEAL.margin,
    flat: f['Retainer / Month'] || 0, seconds: f['Min Call Seconds'] ?? NEW_DEAL.seconds, repeat: f['Repeat Days'] ?? NEW_DEAL.repeat, due: f['Days To Pay'] ?? NEW_DEAL.due, start: f['Start Date'] || '',
  }
}

// A check-in sent twice at the same moment can save the same call twice. Only the first one counts.
const onePerCall = (rows) => {
  const first = {}
  const key = ({ fields: f }) => f['Call ID'] && `${f.Partner?.[0]} ${f['Call ID']}`
  for (const r of rows) if (key(r) && (!first[key(r)] || r.createdTime + r.id < first[key(r)].createdTime + first[key(r)].id)) first[key(r)] = r
  return rows.filter((r) => !key(r) || first[key(r)] === r)
}

export function shape(all, now = new Date()) {
  const raw = { ...all, Opportunities: onePerCall(all.Opportunities) }
  const today = day(now)
  const byId = Object.fromEntries(Object.values(raw).flat().map((r) => [r.id, r.fields]))
  const first = (ids) => byId[ids?.[0]]

  // Free Calls Used counts every trial a territory ever had, so this trial's own share is worked out from its start time.
  const trial = (id, f) => {
    const from = f['Count Calls From']
    const used = f['Free Calls Used'] || 0
    const mine = from ? raw.Calls.filter(({ fields: c }) => c.Answered && c.Territory?.includes(id) && c['Call Time'] >= from).length : used
    return { sent: mine, given: Math.max(0, (f['Free Calls Allowed'] || 0) - (used - mine)), started: from || '' }
  }
  // Areas typed in HQ have no City record, only a name like "Roadside Assistance - Fresno, CA".
  const named = (name = '') => name.split(' - ').slice(1).join(' - ')
  const territories = raw.Territories.map(({ id, fields: f }) => {
    const city = first(f.City)
    return {
      id,
      name: f.Territory || '',
      nicheId: f.Niche?.[0],
      siteId: f.Site?.[0],
      partnerId: f['Current Partner']?.[0],
      niche: first(f.Niche)?.Niche || '',
      industry: first(f.Niche)?.Industry || '',
      trade: first(f.Niche)?.Category || '',
      city: city?.City || '',
      place: city ? [city.City, city.State].filter(Boolean).join(' ') : named(f.Territory),
      population: city?.Population || 0,
      ticket: first(f.Niche)?.['Avg Ticket'] || 0,
      target: f['Target Monthly Revenue'] || 0,
      trend: f['Trends 90D'] || f['Trends 12M'] || 0,
      note: [f['Competition Notes'], f.Notes].filter(Boolean).join('\n'),
      site: first(f.Site)?.['Site Name'] || '',
      stage: f.Stage || 'Research',
      partner: first(f['Current Partner'])?.Company || '',
      freeAllowed: f['Free Calls Allowed'] || 0,
      freeUsed: f['Free Calls Used'] || 0,
      ...trial(id, f),
    }
  })
  const terr = Object.fromEntries(territories.map((t) => [t.id, t]))

  const niches = raw.Niches.map(({ id, fields: f }) => ({
    id, name: f.Niche || '', category: f.Category || '', industry: f.Industry || '', urgency: f.Urgency || '', season: f['Peak Season'] || '', status: f.Status || 'Not set',
    ticket: f['Avg Ticket'] || 0, typical: f['Typical Ticket'] || '', siteId: f.Site?.[0] || '', note: f.Notes || '', scores: Object.fromEntries(CRITERIA.map(([key, field]) => [key, f[field] || 0])),
  }))

  // The campaign (niche) behind a number. Its area says it best, unless the number has since moved to a website for something else.
  // A website with several niches shows them all, because nothing says which one the caller wanted.
  const campaignOf = (t, siteId) => {
    const names = niches.filter((n) => siteId && n.siteId === siteId && statusOf(n) !== 'Dropped').map((n) => n.name)
    return t?.niche && (!names.length || names.includes(t.niche)) ? t.niche : names.join(' / ')
  }

  const websites = raw.Sites.map(({ id, fields: f }) => {
    const mine = territories.filter((t) => t.siteId === id)
    return {
      id,
      name: f['Site Name'] || '',
      repo: (f['GitHub Repo'] || '').replace(/^https?:\/\/github\.com\//, '').replace(/\/$/, ''),
      url: f['Custom Domain'] || f['Netlify URL'] || '',
      hosted: Boolean(f['Netlify Site ID'] && !f['GitHub Repo']),
      status: f.Status || 'Not set',
      cities: new Set(mine.map((t) => t.place).filter(Boolean)).size,
      territories: mine.length,
      note: f.Notes || '',
      counts: !f['Outside The 10'],
    }
  })

  const listings = raw['Google Listings'].map(({ id, fields: f }) => ({
    id, name: f['Listing Name'] || '', url: webAddress(f['Listing URL']), account: f['Google Account'] || '', status: f.Verification || 'Not set', note: f.Notes || '',
  }))

  // When the partner got the number. Calls before that were someone else's.
  const since = (f) => f?.['Given At'] || raw.Territories.find((t) => f?.Territory?.includes(t.id) && t.fields['Current Partner']?.[0] === f.Partner?.[0])?.fields['Count Calls From'] || ''

  const calls = raw.Calls.map(({ id, createdTime, fields: f }) => {
    const t = terr[f.Territory?.[0]]
    const number = first(f['Tracking Number'])
    const owner = number?.Partner?.length ? { id: number.Partner[0], from: since(number) } : { id: t?.partnerId, from: t?.started || '' }
    const at = f['Call Time'] || createdTime
    return {
      id,
      callId: f['Call ID'] || '',
      date: f['Call Time'] || createdTime,
      caller: f['Caller Number'] || 'Unknown caller',
      site: t?.site || first(number?.Site)?.['Site Name'] || '',
      campaign: t?.niche || campaignOf(terr[number?.Territory?.[0]], t?.siteId || number?.Site?.[0]),
      city: t?.place || '',
      status: f.Answered ? 'Answered' : 'Missed',
      outcome: f.Outcome || '',
      duration: Math.round(f.Duration || 0),
      recording: f['Recording URL'] || '',
      job: f.Outcome === 'Booked',
      tracking: number?.['Tracking Number'] || '',
      numberId: f['Tracking Number']?.[0],
      ...ownerAt(owner, at),
    }
  }).sort((a, b) => b.date.localeCompare(a.date))

  const place = (f) => terr[f['Source (Territory)']?.[0]]?.place || f.Notes?.match(/^City: (.+)$/m)?.[1] || ''
  // The website whose form this came from. addLead in siteForms.js writes that line.
  const formSite = (f) => f.Notes?.match(/^Request from (.+?)(?:, page .*)?$/m)?.[1] || ''
  const partnerName = (f) => first(f.Partner)?.Company || ''
  const service = (f) => f.Service || f.Opportunity || ''

  const customers = raw.Opportunities.filter((r) => r.fields.Pipeline !== 'Partner Deals')
  const jobs = customers.filter(({ fields: f }) => f.Partner && (f['Job Status'] || f['Final Job Value'])).map(({ id, createdTime, fields: f }) => ({
    id,
    partnerId: f.Partner[0],
    date: f['Job Date'] || day(new Date(createdTime)),
    desc: f['Job Description'] || service(f),
    total: f['Final Job Value'] || 0,
    status: f['Job Status'] || 'Not Started',
    pct: pct(f['Commission %']),
    paid: f['Commission Payment'] === 'Paid',
    lost: f.Stage === 'Lost',
    name: f['Contact Name'] || '',
    phone: f['Contact Phone'] || '',
  })).sort((a, b) => b.date.localeCompare(a.date))

  const partners = raw.Partners.map(({ id, createdTime, fields: f }) => {
    const mine = jobs.filter((j) => j.partnerId === id)
    const cut = (j) => (j.total * j.pct) / 100
    const deal = raw.Agreements.find((a) => a.fields.Partner?.includes(id) && a.fields.Status === 'Active')?.fields
    const trials = territories.filter((t) => t.partnerId === id)
    return {
      id,
      company: f.Company || 'Unnamed partner',
      contact: f['Contact Name'] || '',
      email: f.Email || '',
      phone: f.Phone || '',
      stage: f.Stage || 'Prospect',
      since: f['Stage Entered'] || '',
      industry: f.Industry || first(f.Services)?.Industry || '',
      trade: f.Trade?.[0] || first(f.Services)?.Category || '',
      serviceIds: f.Services || [],
      services: (f.Services || []).map((s) => byId[s]?.Niche).filter(Boolean),
      city: f.City || trials[0]?.place || '',
      value: f['Deal Value'] || 0,
      source: f.Source || '',
      notes: f.Notes || '',
      archived: Boolean(f.Archived),
      created: createdTime,
      siteId: f.Site?.[0] || trials.find((t) => t.siteId)?.siteId || '',
      site: first(f.Site)?.['Site Name'] || trials.find((t) => t.site)?.site || '',
      calls: calls.filter((c) => c.partnerId === id && c.status === 'Answered').length,
      jobs: mine.filter((j) => j.status === 'Done').length,
      jobValue: sum(mine, (j) => j.total),
      commissionPct: pct(deal?.['Commission %']),
      deal: dealOf(deal),
      crm: f.CRM || '',
      checkIn: f['Check-in Key'] || '',
      paid: sum(mine.filter((j) => j.paid), cut),
      unpaid: sum(mine.filter((j) => !j.paid && j.status === 'Done'), cut),
      freeAllowed: sum(trials, (t) => t.freeAllowed),
      freeUsed: sum(trials, (t) => t.freeUsed),
    }
  })

  const invoices = raw['Revenue Ledger'].filter(({ fields: f }) => f['Stripe Invoice']).map(({ id, createdTime, fields: f }) => ({
    id, partnerId: f.Partner?.[0] || '', partner: partnerName(f), number: f['Invoice Number'] || '', amount: f.Amount || 0, sent: f.Date || day(new Date(createdTime)), due: f.Due || '', paidOn: f['Paid On'] || '', link: webAddress(f['Pay Link']),
    items: (f.Items || '').split('\n').filter(Boolean),
    status: f.Status === 'Owed' ? 'Not sent' : f.Status === 'Invoiced' ? (f.Due && f.Due < today ? 'Overdue' : 'Sent') : f.Status || 'Not sent',
  })).sort((a, b) => b.sent.localeCompare(a.sent) || b.number.localeCompare(a.number))

  const numbers = raw['Phone Numbers'].map(({ id, fields: f }) => {
    const t = terr[f.Territory?.[0]]
    return {
      id,
      number: f['Tracking Number'] || '',
      siteId: f.Site?.[0] || t?.siteId || '',
      site: first(f.Site)?.['Site Name'] || t?.site || '',
      campaign: campaignOf(t, f.Site?.[0] || t?.siteId),
      city: t?.place || '',
      partnerId: f.Partner?.[0] || '',
      since: f.Partner?.length ? since(f) : '',
      partner: partnerName(f),
      forwardTo: f['Forwards To'] || '',
      status: f.Status || 'Available',
      whisper: f['Whisper Message'] || '',
      calls: calls.filter((c) => c.numberId === id).length,
    }
  })

  // One client per customer: their jobs grouped by phone, then email, then name.
  const people = {}
  for (const r of customers) {
    const f = r.fields
    const key = f['Contact Phone']?.replace(/\D/g, '') || f['Contact Email']?.toLowerCase() || f['Contact Name']?.toLowerCase() || r.id
    ;(people[key] ||= []).push(r)
  }
  const doneFor = new Set(raw.Activities.filter((a) => a.fields.Done).flatMap((a) => a.fields.Opportunity || []))
  const clients = Object.values(people).map((rows) => {
    const when = (r) => r.fields['Job Date'] || day(new Date(r.createdTime))
    const [last] = rows.sort((a, b) => when(b).localeCompare(when(a)))
    const f = last.fields
    const finished = rows.filter((r) => FINISHED.includes(r.fields.Stage))
    return {
      id: last.id,
      name: f['Contact Name'] || f.Opportunity || 'Unnamed client',
      phone: f['Contact Phone'] || '',
      email: f['Contact Email'] || '',
      service: service(f),
      city: place(f),
      partner: partnerName(f),
      stage: f.Stage || 'New Lead',
      spent: sum(finished, (r) => r.fields['Final Job Value'] || r.fields.Value),
      last: when(last),
      follow: !finished.length ? '' : finished.length > 1 ? 'Repeat customer' : doneFor.has(finished[0].id) ? 'Followed up' : 'Follow up',
      discount: Boolean(f['Repeat Discount Eligible']),
      jobs: rows.map((r) => ({ id: r.id, service: service(r.fields), stage: r.fields.Stage || 'New Lead', value: r.fields['Final Job Value'] || r.fields.Value || 0, date: when(r), form: formSite(r.fields), at: r.createdTime })),
    }
  }).sort((a, b) => b.last.localeCompare(a.last))

  const [y, m] = today.split('-').map(Number)
  const revenueSeries = Array.from({ length: 6 }, (_, i) => {
    const d = new Date(Date.UTC(y, m - 6 + i, 1))
    const key = d.toISOString().slice(0, 7)
    return {
      m: d.toLocaleString('en-US', { month: 'short', timeZone: 'UTC' }),
      v: sum(raw['Revenue Ledger'].filter(({ fields: f }) => f.Status === 'Paid' && ((f['Paid On'] || f.Date)?.slice(0, 7) || f.Period) === key), (r) => r.fields.Amount),
    }
  })

  const activity = raw.Activities.filter(({ fields: f }) => f.Partner?.length).map(({ id, createdTime, fields: f }) => ({
    id, type: f.Type || 'Note', what: f.Activity || '', note: f['Next Step'] || '', partner: partnerName(f), partnerId: f.Partner[0], date: f.Date || createdTime,
  })).sort((a, b) => b.date.localeCompare(a.date))
  const outreach = activity.filter((a) => ['Email', 'Call', 'Text'].includes(a.type))
  const clock = (d) => new Intl.DateTimeFormat('en-US', { timeZone: TZ, hour: 'numeric', minute: '2-digit' }).format(new Date(d))

  const quiet = new Date(now.getTime() - FOLLOW_UP_DAYS * 86_400_000).toISOString()
  // The password stays on the server. The page only learns whether the inbox works.
  const inboxes = raw.Inboxes.filter((r) => r.fields.Password).map(({ id, fields: f }) => ({
    id, mailbox: f.Mailbox || '', provider: f.Provider || '', service: f.Service || '', color: /^#[0-9a-f]{6}$/i.test(f.Color) ? f.Color : '#888888', on: Boolean(f.On),
    checked: f['Last Checked'] || '', sign: f['Sign As'] || '', offer: f.Style || '', show: (f.Show || '').split(',').filter((k) => KINDS[k]), also: f['Always Show'] || '', folder: f.Folder || '', problem: f.Problem || '', google: f.Password.startsWith('google:'),
  }))
  const emails = raw.Emails.filter(({ fields: f }) => inboxes.some((i) => i.mailbox === f.Mailbox)).map(({ id, createdTime, fields: f }) => {
    const kind = KINDS[f.Kind] ? f.Kind : 'partner'
    const date = f['Last Message At'] || createdTime
    const status = EMAIL_STATUSES.includes(f.Status) ? f.Status : 'Waiting'
    const late = status === 'Waiting' && kind === 'partner' && date < quiet
    return {
      id, kind, date, inboxId: inboxes.find((i) => i.mailbox === f.Mailbox).id, status: late ? 'Follow Up' : status, subject: f.Subject || '(no subject)',
      name: f['From Name'] || f['From Email'] || '', email: f['From Email'] || '', phone: f.Phone || '', site: f.Site || '', service: f.Service || '',
      partnerId: f.Partner?.[0] || '', partner: partnerName(f), summary: f.Summary || '', message: f.Message || '', next: f['Next Step'] || (late ? 'Send a short follow-up' : ''), reply: f['Suggested Reply'] || '',
    }
  }).sort((a, b) => b.date.localeCompare(a.date))

  const notifications = [
    ...activity.filter((a) => a.type === 'Meeting' && a.date >= now.toISOString() && day(new Date(a.date)) === today)
      .map((a) => ({ id: 'meet' + a.id, tone: 'gold', title: 'Meeting today', body: `${a.partner}, ${clock(a.date)}`, time: '', to: `/partners/${a.partnerId}` })),
    ...toPitch({ territories, partners }).map(({ t, p }) => ({
      id: 'trial' + t.id, tone: 'red', title: 'Free leads used up', body: `${p.company}, ${t.name}: ${p.email ? 'your email is ready to send' : 'give them a call'}`, time: '', to: '/outreach',
    })),
    ...emails.filter((e) => e.status === 'Needs Reply')
      .map((e) => ({ id: 'mail' + e.id, tone: 'red', title: e.kind === 'site' ? 'New customer request' : e.kind === 'partner' ? 'Email needs your reply' : 'Business email', body: e.kind === 'site' ? [e.name, e.service, e.site].filter(Boolean).join(', ') : `${e.partner || e.name}: ${e.subject}`, time: day(new Date(e.date)), to: '/outreach' })),
    ...inboxes.filter((i) => i.on && i.problem).map((i) => ({ id: 'box' + i.id, tone: 'red', title: 'An inbox stopped working', body: `${i.mailbox}: ${i.problem}`, time: '', to: '/outreach' })),
    ...invoices.filter((i) => i.status === 'Paid' && i.paidOn >= day(new Date(now.getTime() - 3 * 86_400_000)))
      .map((i) => ({ id: 'paid' + i.id, tone: 'gold', title: 'Invoice paid', body: `${i.partner}, $${i.amount.toLocaleString('en-US')}`, time: i.paidOn, to: '/billing' })),
    ...activity.filter((a) => a.what.startsWith('Check-in: ') && a.date >= new Date(now.getTime() - 3 * 86_400_000).toISOString())
      .map((a) => ({ id: 'check' + a.id, tone: 'gold', title: 'A partner checked in', body: `${a.partner} ${a.what.slice(10)}`, time: day(new Date(a.date)), to: `/partners/${a.partnerId}?tab=jobs` })),
    ...partners.filter((p) => p.unpaid > 0)
      .map((p) => ({ id: 'owed' + p.id, tone: 'gold', title: 'Commission unpaid', body: `${p.company} owes $${Math.round(p.unpaid).toLocaleString('en-US')}`, time: '' })),
    ...clients.filter((c) => c.stage === 'New Lead')
      .map((c) => ({ id: 'client' + c.id, tone: 'gold', title: 'New client', body: [c.name, c.service, c.city].filter(Boolean).join(', '), time: c.last, to: `/clients?q=${encodeURIComponent(c.name)}` })),
    ...raw.Activities.filter(({ fields: f }) => f.Type === 'Task' && !f.Done && !f.Activity?.startsWith(USED_UP))
      .map(({ id, fields: f }) => ({ id: 'task' + id, tone: 'gray', title: f.Activity || 'Task', body: f['Next Step'] || '', time: f.Date ? day(new Date(f.Date)) : '' })),
  ].slice(0, 20)

  return { activity, outreach, niches, websites, listings, territories, partners, jobs, calls, numbers, clients, revenueSeries, notifications, emails, inboxes, invoices }
}
