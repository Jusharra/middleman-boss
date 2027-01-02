// Works out what a partner owes from their deal. Shared by the pages and the server, and pure, so it is easy to test.
export const TYPES = { call: 'Pay per call', commission: 'Commission', flat: 'Flat fee', mix: 'Mix' }
export const MODELS = { call: 'Per Call', commission: 'Commission', flat: 'Retainer', mix: 'Hybrid' }
export const ENTRY = { call: 'Per-Call Fee', commission: 'Commission', flat: 'Retainer', mix: 'Other' }
export const DUE_DAYS = { 0: 'to pay the same day', 3: '3 days to pay', 7: '7 days to pay' }
export const MAX_LINES = 100
export const NEW_DEAL = { type: '', fee: 0, pct: 0, base: 'price', margin: 40, flat: 0, seconds: 60, repeat: 30, due: 7, start: '' }

const DAY = 86_400_000
export const cents = (n) => Math.round(n * 100) / 100
export const cash = (n) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' })
export const sum = (lines) => cents(lines.reduce((s, l) => s + l.amount, 0))
export const has = (deal, type) => deal?.type === type || deal?.type === 'mix'
// Commission as a share of the job price, which is the only number a partner can show you.
export const shareOfPrice = (d) => (d.base === 'profit' ? (d.pct * d.margin) / 100 : d.pct)

const localDay = (iso) => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date(iso))
export const nice = (d) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-US', { month: 'short', day: 'numeric', timeZone: 'UTC' })
export const addDays = (d, n) => new Date(Date.parse(`${d}T12:00:00Z`) + n * DAY).toISOString().slice(0, 10)

// A call counts when it was answered, long enough, and not from a caller who was just billed.
export function sortCalls(calls, { seconds, repeat, start }) {
  const last = {}
  return calls.filter((c) => localDay(c.date) >= start).sort((a, b) => a.date.localeCompare(b.date)).map((c) => {
    const who = c.caller.replace(/\D/g, '')
    const again = who && last[who] && Date.parse(c.date) - last[who] < repeat * DAY
    const why = c.status !== 'Answered' ? 'Missed call' : c.duration < seconds ? `Under ${seconds} seconds` : again ? 'Same caller again' : ''
    if (!why) last[who] = Date.parse(c.date)
    return { ...c, why }
  })
}

// The months of a flat fee that have started, counted from the day the deal began.
export function months(start, today) {
  const [y, m, d] = start.split('-').map(Number)
  const at = (i) => {
    const end = new Date(Date.UTC(y, m + i, 0)).getUTCDate()
    return new Date(Date.UTC(y, m - 1 + i, Math.min(d, end))).toISOString().slice(0, 10)
  }
  const out = []
  for (let i = 0; i < 60 && at(i) <= today; i++) out.push({ from: at(i), to: addDays(at(i + 1), -1) })
  return out
}

// Everything the deal covers that is not on an invoice yet. A line with a `why` is left out by the call rules.
export function linesFor(deal, { calls = [], jobs = [], billed = new Set(), today }) {
  if (!deal?.type || !deal.start) return []
  const lines = []
  if (has(deal, 'flat') && deal.flat > 0) for (const m of months(deal.start, today)) lines.push({ key: `flat-${m.from}`, what: `Monthly fee, ${nice(m.from)} to ${nice(m.to)}`, note: '', amount: cents(deal.flat) })
  if (has(deal, 'call') && deal.fee > 0) for (const c of sortCalls(calls, deal)) lines.push({ key: c.callId || c.id, what: `Call from ${c.caller}`, note: nice(localDay(c.date)), amount: c.why ? 0 : cents(deal.fee), why: c.why })
  if (has(deal, 'commission')) for (const j of jobs) {
    const pct = j.pct || shareOfPrice(deal)
    if (!j.paid && j.status === 'Done' && j.date >= deal.start && pct > 0 && j.total > 0) lines.push({ key: j.id, what: j.desc || 'Finished job', note: `${cents(pct)}% of ${cash(j.total)}, ${nice(j.date)}`, amount: cents((j.total * pct) / 100) })
  }
  return lines.filter((l) => !billed.has(l.key))
}

export const openLines = (data, p, today) => linesFor(p.deal, {
  calls: data.calls.filter((c) => c.partnerId === p.id), jobs: data.jobs.filter((j) => j.partnerId === p.id), today,
  billed: new Set(data.invoices.filter((i) => i.partnerId === p.id && i.status !== 'Cancelled').flatMap((i) => i.items)),
})

// Stripe's US prices, January 2027: 0.4% for the invoice, plus 2.9% and 30 cents by card, or 0.8% up to $5 by bank.
export const fees = (n) => ({ card: cents(n * 0.033 + 0.3), bank: cents(n * 0.004 + Math.min(5, n * 0.008)) })
