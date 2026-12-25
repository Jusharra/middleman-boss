// Decides which emails HQ keeps. Pure, so it is easy to test. Whatever is not picked here is never opened or saved.
import { isMain } from '../../src/lib/inbox.js'

const FORMS = 'formresponses@netlify.com'
const FREE = ['gmail.com', 'yahoo.com', 'ymail.com', 'hotmail.com', 'outlook.com', 'live.com', 'msn.com', 'aol.com', 'icloud.com', 'me.com', 'att.net', 'comcast.net', 'sbcglobal.net', 'proton.me', 'protonmail.com']
// Companies the business itself runs on, and California's business filings office.
const RUNS_ON = ['netlify.com', 'hostinger.com', 'callfire.com', 'airtable.com', 'sos.ca.gov']
const ROBOT = /^(no-?reply|do-?not-?reply|notifications?|alerts?|mailer-daemon|postmaster|bounce)/i
const domain = (email = '') => email.split('@')[1] || ''
const under = (d, list) => list.some((x) => d === x || d.endsWith('.' + x))

// Netlify's form emails, and the Airtable intake emails such as "New roadside call: Flat Tire in Fresno".
const isRequest = (mail) => mail.email === FORMS || (under(domain(mail.email), ['airtableemail.com']) && /^new\b.*\b(call|request|quote|intake)\b/i.test(mail.subject || ''))

export const wordsOf = (inbox) => (inbox['Always Show'] || '').split(',').map((w) => w.trim()).filter((w) => w.length > 2)
// The words the mail server looks for: the ones you asked for, and the service, unless the inbox is for the whole business.
export const searchWords = (inbox) => (inbox.Folder ? [] : [...new Set([...wordsOf(inbox), ...(inbox.Service && !isMain(inbox.Service) ? [inbox.Service] : [])])])

export function partnerOf(email, partners) {
  if (!email) return undefined
  const at = (p) => (p.fields.Email || '').trim().toLowerCase()
  return partners.find((p) => at(p) === email) || (FREE.includes(domain(email)) ? undefined : partners.find((p) => at(p) && domain(at(p)) === domain(email)))
}

// Returns 'site', 'partner', 'business', or '' for an email that stays out of HQ.
export function kindOf(mail, inbox, partners) {
  if (!mail.email || mail.email === inbox.Mailbox?.toLowerCase()) return ''
  const show = (inbox.Show || '').split(',')
  const asked = wordsOf(inbox).some((w) => mail.words.includes(w))
  const kind = isRequest(mail) ? 'site'
    : partnerOf(mail.email, partners) ? 'partner'
      : under(domain(mail.email), RUNS_ON) && !mail.bulk ? 'business'
        : inbox.Service && mail.words.includes(inbox.Service) && !mail.bulk && !ROBOT.test(mail.email) ? 'partner'
          : ''
  // You put it in the folder yourself, so nothing in there is left out.
  if (inbox.Folder) return kind || (isMain(inbox.Service) || mail.bulk || ROBOT.test(mail.email) ? 'business' : 'partner')
  if (kind && show.includes(kind)) return kind
  return asked ? kind || 'business' : ''
}

const plain = (s) => s.toLowerCase().replace(/[^a-z0-9]/g, '')
// Reads the "Name: Ann" lines of a Netlify form email. The answer can also sit on the next line.
export function formFields(text = '') {
  const out = {}
  const lines = text.split('\n').map((l) => l.trim().replace(/^[*•-]\s*/, '').replace(/\*/g, ''))
  lines.forEach((line, i) => {
    const [, key, value] = line.match(/^([A-Za-z][A-Za-z _()/?-]{1,60}):\s*(.*)$/) || []
    if (!key || /^https?$/i.test(key)) return
    const next = lines.slice(i + 1).find(Boolean) || ''
    const answer = value || (/^[A-Za-z][A-Za-z _()/?-]{1,60}:/.test(next) ? '' : next)
    if (answer) out[plain(key)] ||= answer.slice(0, 300)
  })
  return out
}

// Netlify ends its form emails with a private unsubscribe link, which has no place in HQ.
export const noFooter = (text) => text.replace(/\n-{3,}\s*\n\s*Unsubscribe from these form notifications[\s\S]*$/i, '').trim()
// "flat-tire-change-repair" becomes "Flat Tire Change Repair".
const readable = (s) => (/^[a-z0-9]+(-[a-z0-9]+)+$/.test(s) ? s.replace(/-/g, ' ').replace(/\b[a-z]/g, (c) => c.toUpperCase()) : s)
const tidy = (s) => s.replace(/\(\s*\)/g, '').replace(/[\s.-]+$/, '')

const host = (url) => { try { return new URL(url).hostname.replace(/^www\./, '') } catch { return '' } }
const repo = (f) => (f['GitHub Repo'] || '').replace(/\/$/, '').split('/').pop().toLowerCase()
export function siteOf(mail, sites) {
  const all = `${mail.subject}\n${mail.text}`.toLowerCase()
  const names = (f) => [host(f['Custom Domain']), host(f['Netlify URL']), host(f['Netlify URL']).replace(/\.netlify\.app$/, ''), (f['Site Name'] || '').toLowerCase(), repo(f), repo(f).replace(/-/g, ' ')].filter((n) => n.length > 4)
  // An intake email only says "New roadside call", so the site with that word in its name is the one.
  const hints = (mail.subject.split(':')[0].toLowerCase().match(/[a-z]{6,}/g) || []).filter((w) => !['request', 'intake', 'submission', 'netlify'].includes(w))
  const site = sites.find((s) => names(s.fields).some((n) => all.includes(n))) || sites.find((s) => hints.some((w) => (s.fields['Site Name'] || '').toLowerCase().includes(w)))
  return site?.fields['Site Name'] || ''
}

export const NOT_SHOWN = ['name', 'fullname', 'firstname', 'phone', 'phonenumber', 'email', 'page', 'botfield', 'formname', 'ip', 'useragent', 'referrer', 'sitename', 'siteurl', 'service', 'serviceneeded', 'summary', 'next']
export function request(mail, sites) {
  const f = formFields(noFooter(mail.text))
  const phone = f.phone || f.phonenumber || mail.text.match(/(?<!\d)(?:\+?1[ .-]?)?\(?\d{3}\)?[ .-]?\d{3}[ .-]?\d{4}(?!\d)/)?.[0] || ''
  const service = readable(f.service || f.serviceneeded || '')
  const details = Object.entries(f).filter(([k]) => !NOT_SHOWN.includes(k)).map(([, v]) => tidy(v))
  return {
    name: f.name || f.fullname || f.firstname || mail.text.replace(/\*/g, '').match(/^\s*(\S.{0,60}?) +- +[+(\d]/)?.[1] || 'New request', phone, email: /^\S+@\S+\.\S+$/.test(f.email || '') ? f.email.toLowerCase() : '',
    service, site: siteOf(mail, sites), summary: [...new Set([service, ...details])].filter(Boolean).join('. ').slice(0, 400) || mail.subject,
  }
}
