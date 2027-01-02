// Totals for the customers who called or filled in a form on your websites. Pure, so it is easy to test.
import { digits } from './phone.js'
import { DONE_STAGES } from './stages.js'

const WON = ['Booked', ...DONE_STAGES]
const DAY = 86_400_000
const clock = new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' })
export const dayOf = (d) => clock.format(new Date(d))
export const addDays = (day, n) => new Date(Date.parse(day) + n * DAY).toISOString().slice(0, 10)
export const daysIn = ({ from, to }) => Math.round((Date.parse(to) - Date.parse(from)) / DAY) + 1
export const lastDays = (n, now = Date.now()) => ({ from: addDays(dayOf(now), 1 - n), to: dayOf(now) })
export const before = (range) => ({ from: addDays(range.from, -daysIn(range)), to: addDays(range.from, -1) })

// The same person is recognized by phone number, or by email when there is none.
const person = (phone, email, id) => (digits(phone).length === 10 ? digits(phone) : email?.toLowerCase() || id)

// Every time a customer got in touch. A form can arrive both in Clients and as an email: `person` joins the two.
export function contactsOf({ calls, clients, emails }) {
  return [
    ...calls.map((c) => ({ who: person(c.caller, '', c.id), type: 'call', at: c.date, site: c.site, won: c.job })),
    ...clients.flatMap((c) => c.jobs.filter((j) => j.form).map((j) => ({ who: person(c.phone, c.email, c.id), type: 'form', at: j.at, site: j.form }))),
    ...emails.filter((e) => e.kind === 'site').map((e) => ({ who: person(e.phone, e.email, e.id), type: 'form', at: e.date, site: e.site })),
  ].map((c) => ({ ...c, at: new Date(c.at).toISOString(), day: dayOf(c.at) })).sort((a, b) => a.at.localeCompare(b.at))
}

// One person is one lead in a period, counted where they got in touch first, so calls and forms add up to the total.
export function leadTotals(data, { from, to, site = '' }) {
  const contacts = contactsOf(data).filter((c) => !site || c.site === site)
  const inside = (day) => day >= from && day <= to
  const leads = new Map()
  const won = new Set()
  for (const c of contacts) {
    if (!inside(c.day)) continue
    if (!leads.has(c.who)) leads.set(c.who, c.type)
    if (c.won) won.add(c.who)
  }
  // A job belongs to the customer's last contact before it, so it never counts in two periods.
  let value = 0
  for (const client of data.clients) {
    const who = person(client.phone, client.email, client.id)
    if (!leads.has(who)) continue
    const days = contacts.filter((c) => c.who === who).map((c) => c.day)
    for (const j of client.jobs) {
      if (!WON.includes(j.stage)) continue
      const day = j.form ? dayOf(j.at) : days.filter((d) => d <= j.date).at(-1)
      if (!day || !inside(day) || (j.form && site && j.form !== site)) continue
      won.add(who)
      value += j.value
    }
  }
  const call = [...leads.values()].filter((t) => t === 'call').length
  return { total: leads.size, call, form: leads.size - call, won: won.size, rate: leads.size ? (won.size / leads.size) * 100 : 0, value }
}

// How a number moved against the period before. Nothing to compare with gives no percent.
export function change(now, then) {
  if (now === then) return { text: 'No change', tone: '' }
  if (!then) return { text: 'Up from 0', tone: 'up' }
  const pct = ((now - then) / then) * 100
  return { text: `${pct > 0 ? '+' : ''}${pct.toFixed(1)}%`, tone: pct > 0 ? 'up' : 'down' }
}
