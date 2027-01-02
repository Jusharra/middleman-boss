// Works out what a partner owes from their deal. Pure, so it is easy to test.
export const TYPES = { call: 'Pay per call', commission: 'Commission', flat: 'Flat fee', mix: 'Mix' }
const cents = (n) => Math.round(n * 100) / 100
export const cash = (n) => n.toLocaleString('en-US', { style: 'currency', currency: 'USD' })

// A call counts once per customer, and only when it was answered and long enough to be a real one.
export function sortCalls(calls, { seconds = 60, repeat = 30 }) {
  const last = {}
  return [...calls].sort((a, b) => a.date.localeCompare(b.date)).map((c) => {
    const again = last[c.from] && (new Date(c.date) - new Date(last[c.from])) / 86_400_000 < repeat
    const why = !c.answered ? 'Missed call' : c.secs < seconds ? `Under ${seconds} seconds` : again ? 'Same customer again' : ''
    if (!why) last[c.from] = c.date
    return { ...c, why }
  })
}

export function linesFor(deal, { calls = [], jobs = [], month = 'January' }) {
  if (!deal) return []
  const has = (t) => deal.type === t || deal.type === 'mix'
  const lines = []
  if (has('flat') && deal.flat) lines.push({ id: 'flat', what: `Flat fee, ${month}`, amount: cents(Number(deal.flat)) })
  if (has('call') && deal.fee) for (const c of sortCalls(calls, deal)) lines.push({ id: c.id, what: `Call from ${c.from}`, note: c.date, amount: c.why ? 0 : cents(Number(deal.fee)), why: c.why })
  if (has('commission') && deal.pct) for (const j of jobs) {
    if (j.paid || j.status !== 'Done') continue
    const from = deal.base === 'profit' ? j.total * (Number(deal.margin) || 0) / 100 : j.total
    lines.push({ id: j.id, what: j.desc, note: `${deal.pct}% of ${cash(from)}${deal.base === 'profit' ? ' profit' : ''}, ${j.date}`, amount: cents(from * deal.pct / 100) })
  }
  return lines
}
export const sum = (lines) => cents(lines.reduce((s, l) => s + l.amount, 0))

// Stripe's US prices, January 2027: 0.4% for the invoice, plus 2.9% and 30 cents by card, or 0.8% up to $5 by bank.
export const fees = (n) => ({ card: cents(n * 0.033 + 0.3), bank: cents(n * 0.004 + Math.min(5, n * 0.008)) })
