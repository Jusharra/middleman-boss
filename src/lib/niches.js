// Where a niche stands, as named in Airtable, with the words HQ shows for it. One with no status is still being considered.
export const NICHE_STATUSES = { Researching: 'Considering', Paused: 'Maybe', Active: 'Picked', Dropped: 'Passed' }
export const statusOf = (n) => (NICHE_STATUSES[n.status] ? n.status : 'Researching')

// How fast a customer needs it, as named in Airtable.
export const URGENCIES = { Emergency: 'Right away', Urgent: 'Within days', Planned: 'Can wait' }

// The seven things to weigh, each 1 to 5 where 5 is best: key, Airtable field, name, what it asks, weight.
export const CRITERIA = [
  ['calls', 'Score: Calls', 'Calls', 'Do a lot of people call for this every month?', 2],
  ['need', 'Score: Need', 'Need', 'Is it hard for the customer to put off?', 2],
  ['partners', 'Score: Partners', 'Partners', 'Are there enough local businesses that want these calls?', 1],
  ['ranking', 'Score: Ranking', 'Ranking', 'Is it easy to show up on Google locally?', 1],
  ['loan', 'Score: SBA Loan', 'SBA loan', 'Would a bank finance buying a business like this?', 2],
  ['rules', 'Score: Rules', 'Rules', 'Are the license and referral rules simple?', 1],
  ['solo', 'Score: Solo Fit', 'Solo fit', 'Can you run it alone, with little time and money?', 1],
]
const RISKY = 2

export const scored = (n) => CRITERIA.filter(([k]) => n.scores[k]).length
export const risky = (n) => n.scores.rules > 0 && n.scores.rules <= RISKY

// Out of 5, and only once all seven are in, so a half-scored niche never outranks a finished one.
// Risky rules hold the total down however good the rest looks.
export function scoreOf(n) {
  if (scored(n) < CRITERIA.length) return null
  const weight = CRITERIA.reduce((t, c) => t + c[4], 0)
  const total = CRITERIA.reduce((t, [k, , , , w]) => t + n.scores[k] * w, 0) / weight
  return Math.round((risky(n) ? Math.min(total, RISKY) : total) * 10) / 10
}

export const SORTS = {
  score: ['Best score', (a, b) => (scoreOf(b) ?? -1) - (scoreOf(a) ?? -1)],
  name: ['Name', () => 0],
  ticket: ['Highest job price', (a, b) => b.ticket - a.ticket],
}
export const sortNiches = (niches, by) => [...niches].sort((a, b) => SORTS[by][1](a, b) || a.name.localeCompare(b.name))

// Fills the 10 places: websites that count come first, then picked niches that still need a counted website.
export function lineup(niches, websites, goal) {
  const counted = websites.filter((w) => w.counts)
  const slots = counted.map((w) => ({ id: w.id, name: w.name, site: w, niches: niches.filter((n) => n.siteId === w.id) }))
  const waiting = niches.filter((n) => statusOf(n) === 'Active' && !counted.some((w) => w.id === n.siteId)).map((n) => ({ id: n.id, name: n.name, niches: [n] }))
  const taken = slots.length + waiting.length
  return { slots: [...slots, ...waiting], sites: slots.length, waiting: waiting.length, open: Math.max(0, goal - taken), over: Math.max(0, taken - goal) }
}
