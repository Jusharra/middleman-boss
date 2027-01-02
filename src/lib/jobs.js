// What became of the customers a partner was sent. Shared by the pages and the server, and pure, so it is easy to test.
import { digits } from './phone.js'

const DAY = 86_400_000
export const ASK_DAYS = 60
export const SAID = { won: 'Got the job', open: 'Still talking', lost: "Didn't get it" }

export const CRMS = {
  Jobber: 'To connect: the owner signs in to their Jobber and clicks Allow. HQ has to be registered with Jobber first.',
  'Housecall Pro': 'To connect: they need the MAX plan, and an admin makes a key for you.',
  GoHighLevel: 'To connect: they make a token that can only read contacts and opportunities.',
  Workiz: 'To connect: they switch on the Developer API add-on and make a key.',
  ServiceTitan: "ServiceTitan doesn't let you use a customer's key, so the check-in link is the way to go.",
  'Something else': 'The check-in link works with any CRM.',
  "They don't use one": 'The check-in link opens on their phone and needs no login.',
}

// One line for each caller who got through, with the job that came of it. Withheld numbers can't be followed.
export function leadsOf({ calls, jobs }, p) {
  const mine = jobs.filter((j) => j.partnerId === p.id)
  const people = {}
  for (const c of calls) {
    const phone = digits(c.caller)
    if (c.partnerId !== p.id || c.status !== 'Answered' || phone.length < 10) continue
    if (!people[phone] || c.date > people[phone].date) people[phone] = { id: c.id, call: c.callId || c.id, phone: c.caller, date: c.date }
  }
  return Object.entries(people).map(([phone, l]) => ({ ...l, job: mine.find((j) => digits(j.phone) === phone) })).sort((a, b) => b.date.localeCompare(a.date))
}

const going = (j) => !j.lost && !j.paid && j.status !== 'Done'

// What the partner still has to tell you: recent callers with no answer yet, and jobs that aren't finished.
export function waitingOn(data, p, now = Date.now()) {
  const from = new Date(now - ASK_DAYS * DAY).toISOString()
  const open = data.jobs.filter((j) => j.partnerId === p.id && going(j)).map((j) => ({ id: j.id, job: true, who: j.name || j.phone || 'Customer', about: j.desc, date: j.date }))
  const callers = leadsOf(data, p).filter((l) => !l.job && l.date >= from).map((l) => ({ id: l.id, call: l.call, job: false, who: l.phone, about: 'Called you', date: l.date }))
  return [...open, ...callers].slice(0, 50)
}

export function results(data, p) {
  const leads = leadsOf(data, p)
  const jobs = data.jobs.filter((j) => j.partnerId === p.id)
  const done = jobs.filter((j) => j.status === 'Done' && !j.lost)
  const won = leads.filter((l) => l.job && !l.job.lost).length
  const told = leads.filter((l) => l.job).length
  return {
    sent: leads.length, told, won, finished: leads.filter((l) => l.job?.status === 'Done' && !l.job.lost).length,
    rate: told ? Math.round((won / told) * 100) : null,
    average: done.length ? done.reduce((s, j) => s + j.total, 0) / done.length : 0,
  }
}
