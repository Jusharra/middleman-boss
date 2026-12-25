// Partner stages, exactly as they are named in Airtable, and what the pages call them.
// Potential partners sit on the Leads page. Once there is a meeting or a price to talk about, they sit on the Partners page.
export const LEAD_SIDE = ['Prospect', 'In Conversation', 'Free Trial', 'Pitched', 'Not Ready - Follow Up']
export const PARTNER_SIDE = ['Appointment', 'Ballpark To Send', 'Ballpark Sent', 'Negotiating', 'Paying', 'Exclusive', 'Churned']
export const DEAL_STAGES = [...LEAD_SIDE, ...PARTNER_SIDE]
export const WON = ['Paying', 'Exclusive']
export const SOURCES = ['Facebook Marketplace', 'Google Maps', 'Referral', 'Cold Outreach', 'Inbound Call', 'Other']

const NAMES = { Prospect: 'New', Pitched: 'Offer Sent', 'Not Ready - Follow Up': 'Not Ready (Follow Up)', Appointment: 'Appointments', 'Ballpark To Send': 'Ballpark Need to Send', Churned: 'Ended' }
export const stageName = (s) => NAMES[s] || s
export const HINTS = { 'Ballpark To Send': 'They need a rough price from you', 'Ballpark Sent': 'They have your rough price', Pitched: 'Free leads are used up and you made your offer', Exclusive: 'Paying, and the only partner in that area' }
export const stageTone = { Paying: 'green', Exclusive: 'blue', Churned: 'red', 'Free Trial': 'gold', Pitched: 'gold', Appointment: 'gold', 'Ballpark To Send': 'gold', 'Ballpark Sent': 'gold', Negotiating: 'gold' }
export const isLead = (p) => LEAD_SIDE.includes(p.stage)
export const homeOf = (p) => (isLead(p) ? '/leads' : '/partners')

const COMMON = ['Appliance Repair', 'Cabinets', 'Chimney / Masonry', 'Construction', 'Electrical', 'Flooring', 'Gates / Fence / Metal', 'Heating & Air', 'Plumbing', 'Porta Potty', 'Roadside Assistance', 'Roofing', 'Sewer / Drain', 'Water Heater']
const unique = (list) => [...new Map(list.filter(Boolean).map((x) => [x.toLowerCase(), x])).values()].sort((a, b) => a.localeCompare(b))
export const industriesIn = (rows) => unique(rows.map((r) => r.industry))
export const industryIdeas = ({ partners, niches }) => unique([...COMMON, ...niches.map((n) => n.name), ...partners.map((p) => p.industry)])
const same = (a, b) => a.toLowerCase() === b.toLowerCase()

export const SORTS = {
  newest: ['Newest first', (a, b) => b.created.localeCompare(a.created)],
  name: ['Name, A to Z', (a, b) => a.company.localeCompare(b.company)],
  value: ['Highest value', (a, b) => b.value - a.value],
  city: ['City, A to Z', (a, b) => (a.city || '~').localeCompare(b.city || '~')],
}

export const NO_FILTERS = { industry: '', q: '', site: '', source: '', contact: '', archived: false }
const CONTACT = { phone: (p) => p.phone, email: (p) => p.email, none: (p) => !p.phone && !p.email }
export function pick(rows, f, sort = 'newest') {
  const q = f.q.trim().toLowerCase()
  return rows
    .filter((p) => p.archived === f.archived)
    .filter((p) => !f.industry || same(p.industry, f.industry))
    .filter((p) => !f.site || p.siteId === f.site)
    .filter((p) => !f.source || p.source === f.source)
    .filter((p) => !f.contact || CONTACT[f.contact](p))
    .filter((p) => !q || [p.company, p.contact, p.industry, p.city, p.phone, p.email].join(' ').toLowerCase().includes(q))
    .sort(SORTS[sort][1])
}
export const total = (rows) => rows.reduce((s, p) => s + p.value, 0)

// Reads a CSV from Google Maps tools, GoHighLevel or a plain spreadsheet: headings are matched loosely.
const HEADS = {
  company: ['company', 'companyname', 'business', 'businessname', 'opportunityname', 'opportunity', 'partner', 'name', 'title'],
  contact: ['contact', 'contactname', 'fullname', 'owner', 'ownername'],
  phone: ['phone', 'phonenumber', 'contactphone', 'contactnumber', 'telephone'],
  email: ['email', 'emailaddress', 'contactemail'],
  industry: ['industry', 'industrytype', 'trade', 'category', 'niche', 'service', 'pipeline'],
  city: ['city', 'location', 'citylocation', 'area'],
  state: ['state'],
  value: ['value', 'leadvalue', 'opportunityvalue', 'dealvalue', 'amount'],
  stage: ['stage', 'stagename', 'status'],
  source: ['source'],
  notes: ['notes', 'note'],
}
const plain = (s) => String(s || '').toLowerCase().replace(/[^a-z]/g, '')
export function fromCsv(rows, fallback) {
  return rows.map((row) => {
    const cells = Object.fromEntries(Object.entries(row).map(([k, v]) => [plain(k), String(v ?? '').trim()]))
    const get = (k) => HEADS[k].map((h) => cells[h]).find(Boolean) || ''
    const [city, state] = [get('city'), get('state')]
    const stage = DEAL_STAGES.find((s) => [s, stageName(s)].some((x) => plain(x) === plain(get('stage'))))
    return {
      company: get('company') || get('contact'), contact: get('contact'), phone: get('phone'), email: get('email'), industry: get('industry'),
      city: city && state && !city.includes(',') ? `${city}, ${state}` : city,
      value: Number(get('value').replace(/[$,]/g, '')) || 0,
      stage: stage || fallback, source: SOURCES.find((s) => plain(s) === plain(get('source'))) || '', notes: get('notes'),
    }
  }).filter((r) => r.company)
}
const key = (p) => `${plain(p.company)}|${String(p.phone || '').replace(/\D/g, '').slice(-10)}`
// Leaves out rows that are already on the list, or in the file twice.
export function onlyNew(rows, partners) {
  const seen = new Set(partners.map(key))
  return rows.filter((r) => !seen.has(key(r)) && seen.add(key(r)))
}

export const forExport = (p) => ({ Company: p.company, Contact: p.contact, Phone: p.phone, Email: p.email, Industry: p.industry, City: p.city, Value: p.value, Stage: stageName(p.stage), Source: p.source, Notes: p.notes })

// Starting points for an email. Every one is edited and sent by hand.
const who = (p) => p.contact?.split(' ')[0] || 'there'
const work = (p) => (p.industry ? `${p.industry.toLowerCase().replace(/ \/ /g, ' and ')} ` : '')
const near = (p) => (p.city ? ` in ${p.city}` : '')
export const TEMPLATES = {
  intro: ['First hello', (p) => [`${p.industry || 'Customer'} calls${near(p)}`, `I get calls from people who need ${work(p)}work${near(p)}, and I'm looking for one good company to send them to.\n\nI'd like to send ${p.company} a few for free so you can see what they're like. If they work out, we can talk about a deal after that.\n\nIs this something you'd want to try?`]],
  check: ['Check in', (p) => [`Checking in with ${p.company}`, `I wanted to see how things are going at ${p.company}, and whether you have room for more ${work(p)}jobs right now.\n\nIs there anything you need from me?`]],
  ballpark: ['Ballpark price', (p) => [`Rough price for ${p.company}`, `Here's a rough idea of the price before we settle anything: about ${p.value ? `$${p.value.toLocaleString('en-US')}` : '[your price]'} a month for the ${work(p)}calls${near(p)}.\n\nThe final number depends on how many calls you want and how far you travel.\n\nDoes that work for you?`]],
  follow: ['Follow up', (p) => [`Following up, ${p.company}`, `I know the timing wasn't right when we last talked, so I'm checking back.\n\nI still have ${work(p)}customers${near(p)} looking for help. Would now be a better time to talk?`]],
  meet: ['Set up a meeting', (p) => [`Time to talk, ${p.company}?`, `Could we set up a short call this week to go over the ${work(p)}leads${near(p)}?\n\nTell me a day and time that works for you.`]],
}
export const templateFor = (p) => ({ Prospect: 'intro', 'Not Ready - Follow Up': 'follow', Appointment: 'meet', 'Ballpark To Send': 'ballpark', 'Ballpark Sent': 'follow' })[p.stage] || 'check'
export function letter(p, template, from = '') {
  const [subject, body] = TEMPLATES[template][1](p)
  return { subject, body: `Hi ${who(p)},\n\n${body}\n\nThanks${from ? `,\n${from}` : ''}` }
}

const stamp = (d) => d.toISOString().replace(/[-:]|\.\d{3}/g, '')
export function calendarLink({ title, start, minutes, note, email }) {
  const from = new Date(start)
  const to = new Date(from.getTime() + minutes * 60_000)
  return `https://calendar.google.com/calendar/render?${new URLSearchParams({ action: 'TEMPLATE', text: title, dates: `${stamp(from)}/${stamp(to)}`, ...(note && { details: note }), ...(email && { add: email }) })}`
}
