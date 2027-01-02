// SAMPLE DATA for the billing and CRM preview. Nothing here is real.
export const deals = {
  p1: { type: 'commission', pct: 10, base: 'price', due: 7 },
  p3: { type: 'call', fee: 45, seconds: 60, repeat: 30, due: 7 },
  p9: { type: 'flat', flat: 600, due: 7 },
}
const call = (id, d, from, secs, answered = true) => ({ id, date: `2026-12-${d}`, from, secs, answered })
export const callLog = {
  p3: [
    call('a1', '02', '(661) 555-0101', 312), call('a2', '04', '(661) 555-0102', 188), call('a3', '04', '(661) 555-0103', 21), call('a4', '07', '(661) 555-0104', 405),
    call('a5', '09', '(661) 555-0102', 96), call('a6', '11', '(661) 555-0105', 0, false), call('a7', '12', '(661) 555-0106', 241), call('a8', '15', '(661) 555-0107', 133),
    call('a9', '17', '(661) 555-0108', 520), call('a10', '20', '(661) 555-0109', 174), call('a11', '23', '(661) 555-0110', 38), call('a12', '28', '(661) 555-0111', 267), call('a13', '30', '(661) 555-0112', 209),
  ],
}
export const pastInvoices = [
  { id: 'INV-1003', partnerId: 'p3', what: 'November calls (8)', amount: 360, sent: '2026-12-22', due: '2026-12-29', status: 'Overdue' },
  { id: 'INV-1002', partnerId: 'p1', what: '2 finished jobs', amount: 420, sent: '2026-12-15', due: '2026-12-22', status: 'Paid' },
  { id: 'INV-1001', partnerId: 'p9', what: 'December, flat fee', amount: 600, sent: '2026-12-01', due: '2026-12-08', status: 'Paid' },
]
export const crms = {
  Jobber: { how: 'sign', word: 'Sign in and allow', steps: ['You send them a link from HQ.', 'The owner signs in to their own Jobber and clicks Allow.', 'They can switch it off in Jobber at any time.'] },
  'Housecall Pro': { how: 'key', word: 'Paste a key', steps: ['They need the MAX plan. Other plans have no key.', 'An admin makes an API key in Housecall Pro.', 'You paste it here. HQ locks it away and never shows it again.'] },
  GoHighLevel: { how: 'key', word: 'Paste a key', steps: ['They open Settings, then Private Integrations.', 'They make one that can only read contacts and opportunities.', 'You paste the token here. HQ locks it away and never shows it again.'] },
  Workiz: { how: 'key', word: 'Paste a key', steps: ['They switch on the Developer API add-on.', 'They make a key and choose Read for jobs.', 'You paste it here. HQ locks it away and never shows it again.'] },
  ServiceTitan: { how: 'ask', note: "ServiceTitan doesn't let an outside business use a customer's key, and its own approval takes a review. Use the job check-in instead." },
  'Something else': { how: 'ask', note: 'No direct connection yet. The job check-in works with any CRM.' },
  "They don't use one": { how: 'ask', note: 'Use the job check-in. It opens on their phone and needs no login.' },
}
export const crmOf = { p1: { name: 'Jobber', on: true }, p3: { name: "They don't use one", on: false }, p9: { name: '', on: false } }
export const sentTo = {
  p1: { funnel: [['Customers you sent', 14], ['They talked to', 11], ['Quoted', 8], ['Booked', 5], ['Job done', 4]], silent: 3, average: 2450 },
}
export const waitingOn = [
  { id: 'w1', name: 'Demo Customer H', what: 'Sewer line, Dec 7' },
  { id: 'w2', name: 'Demo Customer M', what: 'Drain backup, Dec 17' },
  { id: 'w3', name: 'Demo Customer N', what: 'Sewer camera, Dec 28' },
]
