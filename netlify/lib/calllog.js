// Saves CallFire calls into Airtable for partners on a free trial, so Airtable can count their free leads.
import { create, list } from './airtable.js'
import { pages, toCall } from './callfire.js'
import { e164 } from '../../src/lib/voice.js'

const HOUR = 3_600_000

export async function logCalls(now = Date.now(), site = process.env.URL || '') {
  const trials = (await list('Territories')).filter((r) => r.fields.Stage === 'Live - Free Trial' && r.fields['Count Calls From'])
  if (!trials.length) return 0
  const lines = {}
  for (const n of await list('Phone Numbers')) {
    const trial = trials.find((t) => n.fields.Territory?.includes(t.id))
    if (trial) lines[e164(n.fields['Tracking Number'])] = { id: n.id, trial: trial.id, from: Date.parse(trial.fields['Count Calls From']) }
  }
  if (!Object.keys(lines).length) return 0

  const [{ items }, logged] = await Promise.all([
    pages('/calls', { inbound: true, intervalBegin: Math.min(...Object.values(lines).map((l) => l.from)) }),
    list('Calls', { sort: 'Call Time', max: 2000 }),
  ])
  const have = new Set(logged.map((r) => r.fields['Call ID']))
  const rows = items.map(toCall).flatMap((c) => {
    const line = lines[e164(c.tracking)]
    const at = Date.parse(c.date)
    if (!line || at < line.from || have.has(c.id)) return []
    // A call still going on has no result yet. Leave it for the next run.
    if (!c.result && now - at < HOUR) return []
    return [{
      'Call ID': c.id, 'Call Time': c.date, 'Caller Number': c.caller, Answered: c.status === 'Answered', Duration: c.duration,
      ...(c.recording && site && { 'Recording URL': site + c.recording }), 'Tracking Number': [line.id], Territory: [line.trial],
    }]
  })
  if (rows.length) await create('Calls', rows)
  return rows.length
}
