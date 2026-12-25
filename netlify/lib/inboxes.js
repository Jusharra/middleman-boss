// Reads the connected inboxes and keeps the business emails in Airtable: one row per conversation, and one per website request.
import { create, list, update } from './airtable.js'
import { MARK } from './google.js'
import { MailError, readNew } from './mail.js'
import { seal, unseal } from './secret.js'
import { kindOf, partnerOf, request, searchWords, noFooter } from './sort.js'

const MAX_EMAILS = 1000
export const topic = (s = '') => s.replace(/^\s*((re|fwd?|aw)\s*:\s*)+/i, '').trim().toLowerCase()
const short = (s) => s.replace(/\s+/g, ' ').trim().slice(0, 300)

export const lockGoogle = (client, mailbox) => MARK + seal(JSON.stringify(client), mailbox)

export const loginOf = ({ fields: f }) => {
  const google = f.Password?.startsWith(MARK)
  const password = unseal(google ? f.Password.slice(MARK.length) : f.Password, f.Mailbox)
  if (!password) throw new MailError('HQ needs the password for this inbox again')
  return { provider: f.Provider, mailbox: f.Mailbox, sign: f['Sign As'] || '', folder: f.Folder || '', ...(google ? { google: JSON.parse(password) } : { password }) }
}

export async function saveMails(inbox, mails, { rows, partners, sites }) {
  const f = inbox.fields
  const have = new Set(rows.map((r) => r.fields['Thread ID']))
  const added = []
  for (const m of mails) {
    if (have.has(m.id)) continue
    have.add(m.id)
    const site = m.kind === 'site' && request(m, sites)
    const partner = !site && partnerOf(m.email, partners)
    const fields = {
      'Thread ID': m.id, Mailbox: f.Mailbox, Kind: m.kind, Status: 'Needs Reply', 'Last Message At': m.date, Message: site ? noFooter(m.text) : m.text, Subject: m.subject.slice(0, 200),
      'From Name': (site ? site.name : m.name).slice(0, 100), 'From Email': (site ? site.email : m.email) || null, Summary: site ? site.summary : short(m.text) || m.subject,
      Service: site ? site.service || '' : f.Service || '', 'Next Step': '', 'Suggested Reply': '',
      ...(site && { Phone: site.phone, Site: site.site }), ...(partner && { Partner: [partner.id] }),
    }
    // A new message in a conversation HQ already has replaces the older one.
    const same = !site && rows.find((r) => r.fields.Kind !== 'site' && r.fields.Mailbox === f.Mailbox && r.fields['From Email'] === m.email && topic(r.fields.Subject) === topic(m.subject))
    if (same) {
      if (same.fields['Last Message At'] >= m.date) continue
      const { Partner: _, ...rest } = fields
      const keep = same.fields.Partner?.length ? rest : fields
      Object.assign(same.fields, keep)
      if (same.id) await update('Emails', same.id, keep)
    } else {
      const row = { fields }
      rows.push(row)
      added.push(row)
    }
  }
  if (added.length) await create('Emails', added.map((r) => r.fields))
  return added.length
}

export async function checkInbox(inbox, load, read = readNew) {
  const f = inbox.fields
  try {
    let known
    const { next, mails } = await read(loginOf(inbox), { upTo: f['Read Up To'], words: searchWords(f) }, async (seen) => {
      known = await load()
      return seen.map((m) => ({ ...m, kind: kindOf(m, f, known.partners) })).filter((m) => m.kind)
    })
    const added = mails.length ? await saveMails(inbox, mails.sort((a, b) => a.date.localeCompare(b.date)), known) : 0
    // The place it stopped is saved last, so a run that breaks off is simply done again.
    await update('Inboxes', inbox.id, { 'Last Checked': new Date().toISOString(), 'Read Up To': next, Problem: '' })
    return added
  } catch (e) {
    if (!(e instanceof MailError)) throw e
    if (f.Problem !== e.message) await update('Inboxes', inbox.id, { Problem: e.message })
    return 0
  }
}

// Airtable is only asked for the rest once some inbox has new mail, to keep requests low.
export const loader = () => {
  let once
  return () => (once ||= Promise.all([list('Emails', { sort: 'Last Message At', max: MAX_EMAILS }), list('Partners'), list('Sites')]).then(([rows, partners, sites]) => ({ rows, partners, sites })))
}

export async function checkAll() {
  const inboxes = (await list('Inboxes')).filter((r) => r.fields.On && r.fields.Password)
  const load = loader()
  const done = await Promise.allSettled(inboxes.map((i) => checkInbox(i, load)))
  for (const d of done) if (d.status === 'rejected') console.error('inbox check', d.reason?.name, d.reason?.status || '')
  return done.reduce((n, d) => n + (d.value || 0), 0)
}
