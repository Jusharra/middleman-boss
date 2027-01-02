import { NEW_DEAL } from '../lib/billing.js'
// DEMO DATA. Shape mirrors the Airtable base "Middleman Mafia HQ".
// Shown only until Airtable is connected. Live data has the same shape: see netlify/lib/shape.js.

function rng(seed) {
  let s = seed
  return () => {
    s = (s * 16807) % 2147483647
    return (s - 1) / 2147483646
  }
}
const r = rng(42)
const pick = (arr) => arr[Math.floor(r() * arr.length)]

const noScores = { calls: 0, need: 0, partners: 0, ranking: 0, loan: 0, rules: 0, solo: 0 }
export const niches = [
  { id: 'n1', name: 'Water Heater', industry: 'Home Services', category: 'Plumbing', urgency: 'Emergency', season: 'Winter', status: 'Active', ticket: 1500, siteId: 'w1', scores: { calls: 4, need: 5, partners: 4, ranking: 3, loan: 4, rules: 4, solo: 4 } },
  { id: 'n2', name: 'Sewer Line', industry: 'Home Services', category: 'Plumbing', urgency: 'Emergency', season: 'Year round', status: 'Active', scores: { calls: 3, need: 5, partners: 4 } },
  { id: 'n3', name: 'Electric Gate', industry: 'Home Services', category: 'Gates / Fence / Metal', urgency: 'Urgent', season: 'Year round', status: 'Researching' },
  { id: 'n4', name: 'Chimney', industry: 'Construction', category: 'Chimney / Masonry', urgency: 'Urgent', season: 'Fall', status: 'Researching' },
  { id: 'n5', name: 'Epoxy Flooring', industry: 'Construction', category: 'Flooring', urgency: 'Planned', season: 'Spring', status: 'Researching' },
  { id: 'n6', name: 'Cabinet Installation', industry: 'Construction', category: 'Cabinets', urgency: 'Planned', season: 'Year round', status: 'Researching' },
  { id: 'n7', name: 'Sandblasting', industry: 'Construction', category: 'Sandblasting', urgency: 'Planned', season: 'Year round', status: 'Researching' },
  { id: 'n8', name: 'Porta Potty', industry: 'Events / Rentals', category: 'Portable Toilets', urgency: 'Urgent', season: 'Summer', status: 'Paused', siteId: 'w3' },
  { id: 'n9', name: 'Roadside Assistance', industry: 'Automotive', category: 'Towing / Roadside', urgency: 'Emergency', season: 'Year round', status: 'Active', siteId: 'w2' },
].map((n) => ({ ticket: 0, siteId: '', note: '', ...n, scores: { ...noScores, ...n.scores } }))

export const listings = [
  { id: 'g1', name: 'Demo Roadside Repair', url: '', account: 'demo.roadside@example.com', status: 'Verified', note: '' },
  { id: 'g2', name: 'Demo Water Heaters', url: '', account: '', status: 'Pending', note: 'Sample listing' },
]

export const websites = [
  { id: 'w1', name: 'Appliance Heros', repo: 'Jusharra/applianceheros', status: 'Building', cities: 3, territories: 3, url: 'https://centralvalleyapplianceheros.netlify.app', note: 'Water heater city pages', counts: true },
  { id: 'w2', name: 'Curbside Auto', repo: 'Jusharra/curbside-auto', status: 'Live', cities: 3, territories: 0, url: 'https://24hourroadsiderepair.netlify.app', note: 'About 169 calls in roughly two months (your report)', counts: true },
  { id: 'w3', name: 'Porta Potty', repo: 'Jusharra/portapotty', status: 'Building', cities: 1, territories: 0, url: '', note: 'Central Valley', counts: true },
  { id: 'w4', name: 'Lux Connoisseurs', repo: 'Jusharra/concierge-connect', status: 'Live', cities: 0, territories: 0, url: 'https://luxconnoisseurs.com', note: '', counts: false },
]

export const territories = [
  { id: 't1', nicheId: 'n1', industry: 'Home Services', trade: 'Plumbing', niche: 'Water Heater', city: 'Savannah', state: 'GA', site: 'Appliance Heros', stage: 'Building', trend: 62, freeAllowed: 3, freeUsed: 0, partner: null },
  { id: 't2', nicheId: 'n1', industry: 'Home Services', trade: 'Plumbing', niche: 'Water Heater', city: 'Fargo', state: 'ND', site: 'Appliance Heros', stage: 'Building', trend: 71, freeAllowed: 3, freeUsed: 0, partner: null },
  { id: 't3', nicheId: 'n1', industry: 'Home Services', trade: 'Plumbing', niche: 'Water Heater', city: 'Columbia', state: 'SC', site: 'Appliance Heros', stage: 'Live - Free Trial', trend: 58, freeAllowed: 3, freeUsed: 3, sent: 3, given: 3, name: 'Water Heater - Columbia, SC', partnerId: 'p2', partner: 'Demo Plumbing Pros' },
  { id: 't4', nicheId: 'n2', industry: 'Home Services', trade: 'Plumbing', niche: 'Sewer Line', city: 'Dayton', state: 'OH', site: '', stage: 'Research', trend: 34, freeAllowed: 5, freeUsed: 0, partner: null },
  { id: 't5', nicheId: 'n2', industry: 'Home Services', trade: 'Plumbing', niche: 'Sewer Line', city: 'Peoria', state: 'IL', site: '', stage: 'Research', trend: 34, freeAllowed: 5, freeUsed: 0, partner: null },
  { id: 't6', nicheId: 'n2', industry: 'Home Services', trade: 'Plumbing', niche: 'Sewer Line', city: 'Beaumont', state: 'TX', site: '', stage: 'Research', trend: 34, freeAllowed: 5, freeUsed: 0, partner: null },
  { id: 't7', nicheId: 'n2', industry: 'Home Services', trade: 'Plumbing', niche: 'Sewer Line', city: 'Colorado Springs', state: 'CO', site: '', stage: 'Research', trend: 29, freeAllowed: 5, freeUsed: 0, partner: null },
  { id: 't8', nicheId: 'n2', industry: 'Home Services', trade: 'Plumbing', niche: 'Sewer Line', city: 'Salt Lake City', state: 'UT', site: '', stage: 'Research', trend: 25, freeAllowed: 5, freeUsed: 0, partner: null },
  { id: 't9', nicheId: 'n2', industry: 'Home Services', trade: 'Plumbing', niche: 'Sewer Line', city: 'Bend', state: 'OR', site: '', stage: 'Research', trend: 100, freeAllowed: 5, freeUsed: 0, partner: null },
]

const deals = {
  p1: { ...NEW_DEAL, type: 'commission', pct: 10, start: '2026-11-15' },
  p3: { ...NEW_DEAL, type: 'call', fee: 45, start: '2026-12-01' },
  p9: { ...NEW_DEAL, type: 'flat', flat: 600, start: '2026-12-01' },
}
export const invoices = [
  { id: 'i3', number: 'DEMO-0003', partnerId: 'p3', partner: 'Demo Drain Masters', amount: 360, sent: '2026-12-22', due: '2026-12-29', status: 'Overdue', items: ['x1'], link: '', paidOn: '' },
  { id: 'i2', number: 'DEMO-0002', partnerId: 'p1', partner: 'Demo Roofing Co', amount: 420, sent: '2026-12-15', due: '2026-12-22', status: 'Paid', items: ['j1', 'j2'], link: '', paidOn: '2026-12-17' },
  { id: 'i1', number: 'DEMO-0001', partnerId: 'p9', partner: 'Demo Mobile Tire', amount: 600, sent: '2026-12-01', due: '2026-12-08', status: 'Paid', items: ['flat-2026-12-01'], link: '', paidOn: '2026-12-03' },
]

const noPartnerInfo = { crm: '', checkIn: '', contact: 'Sample Contact', email: '', phone: '', industry: '', trade: '', serviceIds: [], services: [], city: '', value: 0, source: '', notes: '', since: '', archived: false, created: '2026-12-01', siteId: '', site: '', calls: 0, jobs: 0, jobValue: 0, commissionPct: 0, unpaid: 0, paid: 0, freeAllowed: 0, freeUsed: 0 }
export const partners = [
  { id: 'p1', company: 'Demo Roofing Co', stage: 'Paying', industry: 'Construction', trade: 'Roofing', city: 'Fresno, CA', value: 900, phone: '(559) 555-0199', source: 'Google Maps', calls: 14, jobs: 5, jobValue: 11200, commissionPct: 10, unpaid: 560, paid: 420, email: 'office@example.com' },
  { id: 'p2', company: 'Demo Plumbing Pros', stage: 'Free Trial', email: 'demo@example.com', industry: 'Home Services', trade: 'Plumbing', serviceIds: ['n1'], services: ['Water Heater'], city: 'Columbia, SC', value: 600, site: 'Appliance Heros', siteId: 'w1', freeAllowed: 3, freeUsed: 3, calls: 3 },
  { id: 'p3', company: 'Demo Drain Masters', stage: 'Exclusive', industry: 'Home Services', trade: 'Plumbing', serviceIds: ['n2'], services: ['Sewer Line'], city: 'Bakersfield, CA', value: 1500, phone: '(661) 555-0142', email: 'drains@example.com', source: 'Referral', crm: "They don't use one", checkIn: 'sample', calls: 41, jobs: 17, jobValue: 36400 },
  { id: 'p9', company: 'Demo Mobile Tire', stage: 'Paying', industry: 'Automotive', trade: 'Towing / Roadside', serviceIds: ['n9'], services: ['Roadside Assistance'], city: 'Clovis, CA', value: 600, phone: '(559) 555-0166', email: 'tires@example.com', source: 'Cold Outreach', calls: 22 },
  { id: 'p4', company: 'Demo Heating & Air', stage: 'Prospect', industry: 'Home Services', trade: 'Heating & Air', city: 'Peoria, IL', value: 500 },
  { id: 'p5', company: 'Demo Towing', stage: 'Appointment', industry: 'Automotive', trade: 'Towing / Roadside', serviceIds: ['n9'], services: ['Roadside Assistance'], city: 'Fresno, CA', value: 700, phone: '(559) 555-0177', email: 'tow@example.com', source: 'Inbound Call' },
  { id: 'p6', company: 'Demo Cabinets', stage: 'Ballpark To Send', industry: 'Construction', trade: 'Cabinets', serviceIds: ['n6'], services: ['Cabinet Installation'], city: 'Clovis, CA', value: 1200, phone: '(559) 555-0133' },
  { id: 'p7', company: 'Demo Chimney Sweeps', stage: 'Not Ready - Follow Up', industry: 'Construction', trade: 'Chimney / Masonry', serviceIds: ['n4'], services: ['Chimney'], city: 'Dayton, OH', value: 300 },
  { id: 'p8', company: 'Demo Septic', stage: 'In Conversation', industry: 'Home Services', trade: 'Plumbing', serviceIds: ['n2'], services: ['Sewer Line'], city: 'Bend, OR', value: 800, phone: '(541) 555-0120' },
].map((p) => ({ ...noPartnerInfo, deal: deals[p.id] || null, ...p }))

export const jobs = [
  { id: 'j6', partnerId: 'p3', date: '2026-12-09', desc: 'Main line cleared', total: 850, status: 'Done', pct: 0, paid: false, name: 'Demo Customer H', phone: '(661) 555-0102' },
  { id: 'j7', partnerId: 'p3', date: '2026-12-15', desc: 'Sewer repair', total: 0, status: 'In Progress', pct: 0, paid: false, name: 'Demo Customer J', phone: '(661) 555-0107' },
  { id: 'j8', partnerId: 'p3', date: '2026-12-12', desc: 'Job from a call', total: 0, status: 'Not Started', pct: 0, paid: false, lost: true, name: '(661) 555-0106', phone: '(661) 555-0106' },
  { id: 'j1', partnerId: 'p1', date: '2026-12-02', desc: 'Roof leak repair', total: 2400, status: 'Done', pct: 10, paid: true },
  { id: 'j2', partnerId: 'p1', date: '2026-12-09', desc: 'Flashing replacement', total: 1800, status: 'Done', pct: 10, paid: true },
  { id: 'j3', partnerId: 'p1', date: '2026-12-15', desc: 'Storm damage patch', total: 3100, status: 'Done', pct: 10, paid: false },
  { id: 'j4', partnerId: 'p1', date: '2026-12-19', desc: 'Gutter and fascia', total: 2500, status: 'Done', pct: 10, paid: false },
  { id: 'j5', partnerId: 'p1', date: '2026-12-22', desc: 'Skylight reseal', total: 1400, status: 'In Progress', pct: 10, paid: false },
]

const cities = ['Savannah GA', 'Fargo ND', 'Columbia SC', 'Dayton OH', 'Peoria IL', 'Fresno CA', 'Bakersfield CA']
const sitesList = ['Appliance Heros', 'Curbside Auto', 'Porta Potty']
const statuses = ['Answered', 'Answered', 'Answered', 'Missed', 'Missed']
const everyCall = Array.from({ length: 48 }, (_, i) => {
  const d = new Date(Date.UTC(2026, 11, 24 - Math.floor(i / 2), 14 + (i % 9), Math.floor(r() * 60)))
  const status = pick(statuses)
  return {
    id: 'c' + (i + 1),
    date: d.toISOString(),
    caller: `(${pick(['912', '701', '803', '937', '559'])}) 555-01${String(Math.floor(r() * 100)).padStart(2, '0')}`,
    site: pick(sitesList),
    city: pick(cities),
    status,
    duration: status === 'Answered' ? 40 + Math.floor(r() * 420) : 0,
    recording: '',
    job: status === 'Answered' && r() > 0.7,
    tracking: '(559) 555-01' + (10 + (i % 6)),
  }
})

const paidCall = (id, d, caller, duration) => ({ id, date: `2026-12-${d}T18:00:00.000Z`, caller, site: 'Curbside Auto', city: 'Bakersfield CA', status: duration ? 'Answered' : 'Missed', duration, recording: '', job: false, tracking: '(559) 555-0111', partnerId: 'p3' })
export const calls = [
  ...everyCall,
  ...[['02', '01', 312], ['04', '02', 188], ['05', '03', 21], ['07', '04', 405], ['09', '02', 96], ['11', '05', 0], ['12', '06', 241], ['15', '07', 133], ['17', '08', 520], ['20', '09', 174]].map(([d, n, secs], i) => paidCall(`b${i + 1}`, d, `(661) 555-01${n}`, secs)),
].map((c) => ({ ...c, campaign: niches.find((n) => websites.some((w) => w.id === n.siteId && w.name === c.site))?.name || '' })).sort((a, b) => b.date.localeCompare(a.date))

export const numbers = [
  { id: 'nb1', number: '(559) 555-0110', site: 'Curbside Auto', city: 'Fresno CA', partnerId: 'p1', partner: 'Demo Roofing Co', forwardTo: '(559) 555-0199', status: 'Assigned - Paid', whisper: 'New lead from your website', calls: 98 },
  { id: 'nb2', number: '(559) 555-0111', site: 'Curbside Auto', city: 'Bakersfield CA', partnerId: 'p3', partner: 'Demo Drain Masters', forwardTo: '(661) 555-0142', status: 'Assigned - Paid', whisper: 'New lead from your website', calls: 71 },
  { id: 'nb3', number: '(559) 555-0112', site: 'Porta Potty', city: 'Fresno CA', partnerId: 'p2', partner: 'Demo Plumbing Pros', forwardTo: '(559) 555-0177', status: 'Assigned - Trial', whisper: 'New lead from your website', calls: 3 },
  { id: 'nb4', number: '(559) 555-0113', site: 'Appliance Heros', city: 'Savannah GA', partnerId: '', partner: '', forwardTo: '', status: 'Available', whisper: '', calls: 0 },
]

export const availableNumbers = [
  { number: '(912) 555-0141', city: 'Savannah', state: 'GA', zip: '', tollFree: false },
  { number: '(912) 555-0156', city: 'Savannah', state: 'GA', zip: '', tollFree: false },
  { number: '(701) 555-0123', city: 'Fargo', state: 'ND', zip: '', tollFree: false },
  { number: '(803) 555-0188', city: 'Columbia', state: 'SC', zip: '', tollFree: false },
  { number: '(937) 555-0164', city: 'Dayton', state: 'OH', zip: '', tollFree: false },
]

export const outreach = []
const ago = (hours) => new Date(Date.now() - hours * 3_600_000).toISOString()
export const inboxes = [
  { id: 'i4', provider: 'Yahoo', mailbox: 'main.sample@yahoo.com', service: 'Main business', color: '#3fbf7f', show: ['site', 'partner', 'business'], also: 'Your LLC name', on: true, checked: ago(0.4), sign: 'Your name', offer: '', folder: '', problem: '' },
  { id: 'i1', provider: 'Gmail', mailbox: 'roadside.sample@gmail.com', service: 'Roadside Assistance', color: '#c4122f', show: ['partner'], on: true, checked: ago(0.4), sign: 'Your name', offer: 'Quick and casual. Tow drivers read on their phone, so three sentences at most.', folder: '', problem: '' },
  { id: 'i2', provider: 'Yahoo', mailbox: 'plumbing.sample@yahoo.com', service: 'Plumbing', color: '#5b8def', show: ['partner'], on: true, checked: ago(0.4), sign: 'Your name', offer: 'Mention that calls are exclusive to one plumber per city.', folder: '', problem: '' },
  { id: 'i3', provider: 'Hostinger', mailbox: 'concierge@yourdomain.com', service: 'Lux concierge', color: '#d6b36a', show: ['partner', 'business'], on: true, checked: ago(0.4), sign: 'Your name, Concierge', offer: 'Polished and discreet. Never talk price in the first email.', folder: '', problem: '' },
]
const mail = (id, inboxId, name, email, subject, status, hours, summary, next = '', reply = '') => ({ kind: 'partner', id, inboxId, name, email, subject, status, date: ago(hours), summary, next, reply, partnerId: '', partner: '', message: '', phone: '', site: '', service: '' })
export const emails = [
  { ...mail('e5', 'i4', 'Sample Customer', '', 'New request from your website', 'Needs Reply', 1, 'Flat tire in Fresno. 2019 Honda Civic, parked at a grocery store.', 'Call them back'), kind: 'site', site: 'Back To Action Roadside', service: 'Roadside Assistance', phone: '(559) 555-0142' },
  { ...mail('e6', 'i4', 'State filing office', 'filings@example.com', 'Your LLC statement is due soon', 'Needs Reply', 20, 'The yearly statement for your LLC is due at the end of next month.', 'File it on the state website, no reply needed'), kind: 'business' },
  mail('e1', 'i1', 'Sample Towing', 'driver@example.com', 'Re: Roadside calls in Fresno', 'Needs Reply', 2, 'He wants to try the free calls and asked which number they will come from.', 'Tell him how the free calls work', 'Hi,\n\nGreat, let\'s get you started. The calls will ring straight to your phone, and you\'ll hear a short message first so you know it\'s one of mine.\n\nWhat\'s the best number to send them to?\n\nThanks,\nYour name'),
  mail('e2', 'i2', 'Sample Plumbing', 'office@example.com', 'Re: Water heater calls', 'Needs Reply', 5, 'They like the idea and asked what it costs once the free calls run out.', 'Explain the two ways to pay', 'Hi,\n\nThe first few calls are free. After that you can pay a commission on the jobs you close, or a flat monthly rate.\n\nI only work with one plumber per city, so the calls go to nobody else.\n\nWhich one would suit you better?\n\nThanks,\nYour name'),
  mail('e3', 'i1', 'Sample Lockout', 'keys@example.com', 'Lockout calls near you', 'Follow Up', 98, 'You offered free calls 4 days ago. No answer yet.', 'Send a short follow-up', 'Hi,\n\nJust checking you saw this. I have lockout calls coming in near you and can send you a few for free.\n\nWant to try it this week?\n\nThanks,\nYour name'),
  mail('e4', 'i3', 'Sample Charter', 'charter@example.com', 'Introduction', 'Waiting', 26, 'You introduced yourself yesterday and asked who handles partnerships.'),
]
export const activity = []

export const notifications = [
  { id: 'n1', tone: 'gold', title: 'Free trial ends in 3 days', body: 'Demo Plumbing Pros: prepare the commission pitch', time: '8:00 AM' },
  { id: 'n2', tone: 'red', title: 'Free leads used up', body: 'Demo Plumbing Pros: your email is ready to send', time: 'Yesterday', to: '/outreach' },
  { id: 'n3', tone: 'gold', title: 'New client', body: 'Demo Customer G, water heater replacement, Columbia SC', time: 'Yesterday', to: '/clients?q=Demo%20Customer%20G' },
  { id: 'n4', tone: 'gray', title: 'Invoice overdue', body: 'Follow up with Demo Drain Masters', time: 'Mon', to: '/billing' },
]

export const revenueSeries = [
  { m: 'Jul', v: 0 }, { m: 'Aug', v: 150 }, { m: 'Sep', v: 420 }, { m: 'Oct', v: 780 },
  { m: 'Nov', v: 1240 }, { m: 'Dec', v: 1440 },
]

export const clients = [
  { id: 'k5', name: 'Demo Customer G', phone: '(803) 555-0171', form: 'Appliance Heros', service: 'Water heater replacement', city: 'Columbia SC', partner: '', stage: 'New Lead', spent: 0, last: '2026-12-24', follow: '', discount: false },
  { id: 'k6', name: 'Demo Customer C', phone: '(559) 555-0172', form: 'Curbside Auto', service: 'Roof leak', city: 'Fresno CA', partner: 'Demo Roofing Co', stage: 'Booked', spent: 0, last: '2026-12-22', follow: '', discount: false },
  { id: 'k1', name: 'Demo Customer E', service: 'Chimney sweep', city: 'Peoria IL', partner: 'Demo Heating & Air', spent: 380, last: '2026-12-18', follow: 'Followed up', discount: true },
  { id: 'k2', name: 'Demo Customer F', phone: '(661) 555-0104', service: 'Sewer camera inspection', city: 'Beaumont TX', partner: 'Demo Drain Masters', spent: 500, last: '2026-12-15', follow: 'Followed up', discount: true },
  { id: 'k3', name: 'Demo Customer J', service: 'Storm damage patch', city: 'Fresno CA', partner: 'Demo Roofing Co', spent: 3100, last: '2026-12-22', follow: 'Follow up', discount: true },
  { id: 'k4', name: 'Demo Customer K', service: 'Roof leak repair', city: 'Fresno CA', partner: 'Demo Roofing Co', spent: 2400, last: '2026-12-02', follow: 'Repeat customer', discount: true },
].map(({ form = '', ...c }) => ({ phone: '', email: '', stage: 'Paid', jobs: [{ id: `${c.id}j`, service: c.service, stage: c.stage || 'Paid', value: c.spent, date: c.last, form, at: `${c.last}T18:00:00.000Z` }], ...c }))
