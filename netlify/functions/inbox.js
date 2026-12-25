// The Outreach page's inboxes. Refuses every request unless it carries a valid GitHub sign-in.
//   POST /api/inbox  { action: add | google | edit | remove | check | send | draft, ... }
// A password goes in once, is encrypted, and is never sent back.
import { randomBytes } from 'node:crypto'
import { GOOGLE_STATE, cookie, getUser } from '../lib/session.js'
import { AirtableError, configured, create, list, remove, removeAll, update } from '../lib/airtable.js'
import { signInUrl } from '../lib/google.js'
import { checkInbox, loader, lockGoogle, loginOf } from '../lib/inboxes.js'
import { MailError, SERVERS, saveDraft, sendMail, testLogin } from '../lib/mail.js'
import { seal } from '../lib/secret.js'
import { COLORS, KINDS } from '../../src/lib/inbox.js'

export const config = { path: '/api/inbox' }

const json = (data, status = 200, headers = {}) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store', ...headers } })
const text = (v, max = 200) => String(v ?? '').trim().slice(0, max)
const isEmail = (v) => /^[^\s@,<>"]+@[^\s@,<>"]+\.[^\s@,<>"]+$/.test(v)
const row = async (table, id) => (await list(table)).find((r) => r.id === id)

const settings = (r) => ({
  Service: text(r.service, 80), 'Sign As': text(r.sign, 100), Style: text(r.offer, 2000), 'Always Show': text(r.also, 300), Folder: text(r.folder, 100),
  Show: Object.keys(KINDS).filter((k) => text(r.folder) || r.show?.includes?.(k)).join(','),
})
const missing = (f) => (!f.Service ? 'Say what this inbox is for' : !f.Show && !f['Always Show'] ? 'Pick at least one kind of email to show' : '')
const clean = (provider, password) => (provider === 'Hostinger' ? String(password ?? '') : String(password ?? '').replace(/\s/g, '')).slice(0, 200)

const freeColor = (all) => COLORS.find((c) => !all.some((i) => i.fields.Color === c)) || COLORS[all.length % COLORS.length]

const actions = {
  async add({ provider, mailbox, password, ...r }) {
    const address = text(mailbox).toLowerCase()
    const pass = clean(provider, password)
    const fields = settings(r)
    if (!Object.hasOwn(SERVERS, provider)) return 'Pick Gmail, Yahoo or your domain'
    if (!isEmail(address)) return 'That email address does not look right'
    if (!pass) return 'Type the password for this inbox'
    if (missing(fields)) return missing(fields)
    const all = await list('Inboxes')
    if (all.some((i) => i.fields.Mailbox?.toLowerCase() === address)) return 'That inbox is already connected'
    await testLogin({ provider, mailbox: address, password: pass, folder: fields.Folder })
    const [id] = await create('Inboxes', [{ ...fields, Mailbox: address, Provider: provider, Password: seal(pass, address), On: true, Color: freeColor(all) }])
    return { id }
  },

  // Saves the inbox switched off, then sends you to Google. The google function switches it on once you are back.
  async google({ id, mailbox, clientId, clientSecret, ...r }, origin) {
    const all = await list('Inboxes')
    const address = text(mailbox).toLowerCase()
    const old = all.find((i) => (id ? i.id === id : i.fields.Mailbox?.toLowerCase() === address))
    if (id && !old) return 'That inbox is no longer connected'
    if (!id && !isEmail(address)) return 'That email address does not look right'
    if (!id && old?.fields.On) return 'That inbox is already connected'
    const box = old?.fields.Mailbox || address
    const fields = settings(r)
    if (missing(fields)) return missing(fields)
    let client = { id: text(clientId), secret: text(clientSecret) }
    if (!client.id && !client.secret && old) client = loginOf(old).google || client
    if (!/^[\w-]+\.apps\.googleusercontent\.com$/.test(client.id)) return 'The client ID ends in .apps.googleusercontent.com. Copy it again from Google'
    if (!client.secret) return 'Paste the client secret from Google'
    const row = { ...fields, Provider: 'Gmail', Password: lockGoogle(client, box), Problem: 'Sign in with Google to finish connecting this inbox', ...(old && { 'Read Up To': '' }) }
    const saved = old ? (await update('Inboxes', old.id, row), old.id) : (await create('Inboxes', [{ ...row, Mailbox: box, Color: freeColor(all) }]))[0]
    const state = randomBytes(24).toString('hex')
    return { url: signInUrl(client, box, origin + '/api/google/callback', state), cookie: cookie(GOOGLE_STATE, `${state}.${saved}`, 1800) }
  },

  // A new password is optional here. Different rules make the next check look back over the last 30 days again.
  async edit({ id, password, ...r }) {
    const inbox = await row('Inboxes', id)
    if (!inbox) return 'That inbox is no longer connected'
    const f = inbox.fields
    const fields = settings(r)
    if (missing(fields)) return missing(fields)
    const pass = clean(f.Provider, password)
    if (pass) {
      await testLogin({ provider: f.Provider, mailbox: f.Mailbox, password: pass, folder: fields.Folder })
      Object.assign(fields, { Password: seal(pass, f.Mailbox), Problem: '' })
    }
    else if (fields.Folder && f.On && (fields.Folder !== f.Folder || f.Problem)) await testLogin({ ...loginOf(inbox), folder: fields.Folder })
    if (fields.Folder && f.On) fields.Problem = ''
    if (['Folder', 'Service', 'Show', 'Always Show'].some((k) => (f[k] || '') !== fields[k])) fields['Read Up To'] = ''
    await update('Inboxes', id, fields)
  },

  // Forgets the inbox, its password and the copies HQ kept. The mailbox itself is not touched.
  async remove({ id }) {
    const inbox = await row('Inboxes', id)
    if (!inbox) return 'That inbox is no longer connected'
    await remove('Inboxes', id)
    await removeAll('Emails', (await list('Emails')).filter((r) => r.fields.Mailbox === inbox.fields.Mailbox).map((r) => r.id))
  },

  async check({ id }) {
    const inboxes = (await list('Inboxes')).filter((r) => r.fields.Password && r.fields.On && (!id || r.id === id))
    const load = loader()
    await Promise.all(inboxes.map((i) => checkInbox(i, load)))
  },

  send: (r) => answer(r, true),
  draft: (r) => answer(r, false),
}

// Who it goes to comes from the saved email, never from the page.
async function answer({ id, text: words }, go) {
  const body = String(words ?? '').trim().slice(0, 20000)
  if (!body) return 'Write your reply first'
  const [mail, inboxes] = await Promise.all([row('Emails', id), list('Inboxes')])
  const inbox = inboxes.find((i) => i.fields.Mailbox === mail?.fields.Mailbox && i.fields.Password)
  if (!mail || !inbox) return 'That email or its inbox is no longer in HQ'
  const f = mail.fields
  if (!isEmail(f['From Email'] || '')) return 'There is no email address to answer'
  const subject = /^re:/i.test(f.Subject || '') ? f.Subject : `Re: ${f.Subject || ''}`
  await (go ? sendMail : saveDraft)(loginOf(inbox), { to: f['From Email'], subject: f.Kind === 'site' ? 'Your request' : subject, text: body, answers: f.Kind === 'site' ? '' : f['Thread ID'] })
  if (!go) return
  // It is sent. If Airtable fails now, the page must not invite sending it twice.
  try {
    await update('Emails', id, { Status: 'Waiting', 'Last Message At': new Date().toISOString(), 'Suggested Reply': '', 'Next Step': '', Summary: `You replied: ${body.replace(/\s+/g, ' ').slice(0, 200)}` })
    if (f.Partner?.length) await create('Activities', [{ Activity: `Emailed: ${subject}`.slice(0, 200), Type: 'Email', Date: new Date().toISOString(), Partner: [f.Partner[0]], Done: true }])
  } catch {
    return { warning: 'Your reply was sent, but HQ could not update this list. Do not send it again' }
  }
}

export default async (req) => {
  if (!getUser(req)) return json({ error: 'Sign in first' }, 401)
  if (!configured()) return json({ error: 'Airtable is not connected yet' }, 501)
  if (req.method !== 'POST') return json({ error: 'Use POST' }, 405)
  if (!req.headers.get('content-type')?.startsWith('application/json')) return json({ error: 'Send JSON' }, 415)
  const body = await req.json().catch(() => null)
  if (!body || !Object.hasOwn(actions, body.action)) return json({ error: 'Unknown change' }, 400)
  try {
    const out = await actions[body.action](body, new URL(req.url).origin)
    if (typeof out === 'string') return json({ error: out }, 400)
    const { cookie: set, ...rest } = out || {}
    return json({ ok: true, ...rest }, 200, set ? { 'Set-Cookie': set } : {})
  } catch (e) {
    if (e instanceof MailError || e instanceof AirtableError) return json({ error: e.message }, 502)
    throw e
  }
}
