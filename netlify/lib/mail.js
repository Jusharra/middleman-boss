// Talks to the mailboxes themselves: IMAP to read, SMTP to send. Reading never marks anything as read, and nothing is ever deleted.
import { ImapFlow } from 'imapflow'
import { simpleParser } from 'mailparser'
import nodemailer from 'nodemailer'
import MailComposer from 'nodemailer/lib/mail-composer/index.js'
import { MailError } from './errors.js'
import { accessToken } from './google.js'

export { MailError }

export const SERVERS = {
  Gmail: { imap: { host: 'imap.gmail.com', port: 993 }, smtp: { host: 'smtp.gmail.com', port: 465 } },
  Yahoo: { imap: { host: 'imap.mail.yahoo.com', port: 993 }, smtp: { host: 'smtp.mail.yahoo.com', port: 465 } },
  // Hostinger does not file sent mail by itself, so HQ puts a copy in the Sent folder.
  Hostinger: { imap: { host: 'imap.hostinger.com', port: 993 }, smtp: { host: 'smtp.hostinger.com', port: 465 }, keepCopy: true },
}
const DAY = 86_400_000
const FIRST_DAYS = 30
const MAX_NEW = 1500
const MAX_OPEN = 100
const MAX_BYTES = 300_000

const HELP = {
  Gmail: "Gmail didn't accept that password. It has to be an app password, not your normal Gmail password",
  Yahoo: "Yahoo didn't accept that password. It has to be an app password, not your normal Yahoo password",
  Hostinger: "Hostinger didn't accept that password. Make a new one under Third-party app passwords for this mailbox",
}
const explain = (e, { provider, google }) => {
  if (e instanceof MailError) return e
  if (e.authenticationFailed || e.code === 'EAUTH') return new MailError(google ? "Google didn't open this mailbox. Sign in again and pick the same address you typed here" : HELP[provider])
  // The server's own words can hold the address, so only the kind of failure is logged.
  console.error('mail', provider, e.code || e.name, e.responseCode || '')
  return new MailError(`${provider} didn't answer properly. Try again in a few minutes`)
}

const authOf = async (login) => (login.google ? { type: 'OAuth2', user: login.mailbox, accessToken: await accessToken(login.google) } : { user: login.mailbox, pass: login.password })

async function withMailbox(login, work) {
  const auth = await authOf(login)
  const client = new ImapFlow({ ...SERVERS[login.provider].imap, secure: true, auth, logger: false, connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 20000 })
  client.on('error', () => {})
  try {
    await client.connect()
    return await work(client)
  } catch (e) {
    throw explain(e, login)
  } finally {
    client.close()
  }
}

// Opens the one folder this inbox reads, or the inbox itself. A folder that is missing is only made while you connect or edit.
async function openFolder(client, { folder }, make) {
  if (!folder) return client.mailboxOpen('INBOX', { readOnly: true })
  const name = folder.toLowerCase()
  const found = (await client.list()).find((f) => f.path.toLowerCase() === name || f.name.toLowerCase() === name)
  if (found?.specialUse || name === 'inbox') throw new MailError(`"${folder}" already holds other mail. Pick a name for a new folder`)
  if (!found && !make) throw new MailError(`HQ can't find the folder "${folder}" anymore. Edit this inbox and save it to make the folder again`)
  return client.mailboxOpen(found ? found.path : (await client.mailboxCreate(folder)).path, { readOnly: true })
}

export const testLogin = (login) => withMailbox(login, async (client) => void (await openFolder(client, login, true)))

// The new part of a message, without the older ones quoted under it.
export const newText = (text = '') => text.replace(/\r/g, '').split(/\n(?=On [^\n]{0,200}(?:\n[^\n]{0,100})?wrote:|-{2,} ?Original Message|_{10,})/)[0]
  .split('\n').filter((l) => !l.startsWith('>')).join('\n').replace(/\n{3,}/g, '\n\n').trim()

// Looks at who wrote and what about for every email since `upTo`. `keep` gets that list and says which ones to open.
export function readNew(login, { upTo, words }, keep) {
  return withMailbox(login, async (client) => {
    await openFolder(client, login)
    const box = String(client.mailbox.uidValidity)
    const [oldBox, oldUid] = (upTo || '').split(':')
    const last = oldBox === box ? Number(oldUid) || 0 : 0
    // Everything in a folder was put there on purpose, so its age doesn't matter.
    const range = last ? { uid: `${last + 1}:*` } : login.folder ? { all: true } : { since: new Date(Date.now() - FIRST_DAYS * DAY) }
    const find = async (query) => ((await client.search({ ...range, ...query }, { uid: true })) || []).filter((uid) => uid > last)
    const uids = (await find({})).sort((a, b) => a - b).slice(-MAX_NEW)
    const next = `${box}:${Math.max(last, client.mailbox.uidNext - 1, ...uids)}`
    if (!uids.length) return { next, mails: [] }

    // The mail server does the word search, so only emails that are kept get opened.
    const hits = {}
    for (const word of words) for (const uid of await find({ text: word })) (hits[uid] ||= new Set()).add(word)
    const seen = []
    for await (const m of client.fetch(uids, { uid: true, envelope: true, internalDate: true, headers: ['list-unsubscribe', 'list-id', 'precedence', 'references'] }, { uid: true })) {
      const head = m.headers?.toString() || ''
      const from = m.envelope.from?.[0] || {}
      seen.push({
        uid: m.uid, id: m.envelope.messageId || `${box}:${m.uid}`, subject: m.envelope.subject || '', name: from.name || '', email: (from.address || '').toLowerCase(),
        replyTo: (m.envelope.replyTo?.[0]?.address || '').toLowerCase(), date: new Date(m.envelope.date || m.internalDate).toISOString(),
        bulk: /^(list-unsubscribe|list-id):|^precedence:\s*(bulk|list|junk)/im.test(head), words: [...(hits[m.uid] || [])],
      })
    }
    const mails = []
    for (const m of (await keep(seen)).slice(-MAX_OPEN)) {
      const got = await client.fetchOne(m.uid, { source: { maxLength: MAX_BYTES } }, { uid: true })
      const parsed = got?.source ? await simpleParser(got.source, { skipImageLinks: true }) : {}
      mails.push({ ...m, text: newText(parsed.text).slice(0, 5000) })
    }
    return { next, mails }
  })
}

const compose = (login, { to, subject, text, answers }) => ({
  from: { name: login.sign || '', address: login.mailbox }, to, subject, text, ...(answers?.startsWith('<') && { inReplyTo: answers, references: answers }),
})
const build = (mail) => new Promise((done, fail) => { new MailComposer(mail).compile().build((e, raw) => (e ? fail(e) : done(raw))) })
const put = (login, use, names, raw, flags) => withMailbox(login, async (client) => {
  const folders = await client.list()
  const folder = folders.find((f) => f.specialUse === use) || folders.find((f) => names.includes(f.name.toLowerCase()))
  if (!folder) throw new MailError(`HQ couldn't find the ${use.slice(1)} folder in that mailbox`)
  await client.append(folder.path, raw, flags)
})

export const saveDraft = async (login, mail) => put(login, '\\Drafts', ['drafts', 'draft'], await build(compose(login, mail)), ['\\Draft', '\\Seen'])

export async function sendMail(login, mail) {
  const server = SERVERS[login.provider]
  const post = nodemailer.createTransport({ ...server.smtp, secure: true, auth: await authOf(login), connectionTimeout: 8000, greetingTimeout: 8000, socketTimeout: 15000 })
  const message = compose(login, mail)
  try {
    await post.sendMail(message)
  } catch (e) {
    throw explain(e, login)
  } finally {
    post.close()
  }
  // The email is already out, so a missing copy must not look like a failed send.
  if (server.keepCopy) await build(message).then((raw) => put(login, '\\Sent', ['sent', 'sent items', 'sent mail'], raw, ['\\Seen'])).catch(() => {})
}
