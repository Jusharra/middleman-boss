// Email conversations with partners, one inbox per service.
export const EMAIL_STATUSES = ['Needs Reply', 'Follow Up', 'Waiting', 'Done']
export const TAB_NAMES = { 'Needs Reply': 'Needs your reply', 'Follow Up': 'Time to follow up', Waiting: 'Waiting on them', Done: 'Done' }
export const emailTone = { 'Needs Reply': 'red', 'Follow Up': 'gold', Done: 'green' }
export const COLORS = ['#c4122f', '#5b8def', '#d6b36a', '#3fbf7f', '#b07cf0', '#f08a4b']

// The only emails HQ keeps. Anything that fits none of these stays in the mailbox and is never saved.
export const KINDS = {
  site: { name: 'Site requests', what: 'New requests from your website forms and your roadside intake' },
  partner: { name: 'Partners', what: 'Leads and partners for one of your services' },
  business: { name: 'Overall business', what: 'Mail about your LLC, websites, phone numbers and the business itself' },
}

// Where each kind of inbox lives, and how to get the password HQ needs.
export const PROVIDERS = {
  Gmail: { hint: 'you@gmail.com', secret: 'App password', where: 'https://myaccount.google.com/apppasswords', steps: ['Open App passwords and make one called "HQ".', 'Paste the 16 letters below.'] },
  Yahoo: { hint: 'you@yahoo.com', secret: 'App password', where: 'https://login.yahoo.com/account/security', steps: ['Open Account Security in Yahoo and find External connections.', 'Click Create app password and call it "HQ". If you don\'t see it, Yahoo doesn\'t offer it for your account, and HQ can\'t connect to it.', 'Paste the password it gives you below.'] },
  Hostinger: { hint: 'partners@yourdomain.com', secret: 'App password', where: 'https://hpanel.hostinger.com/', steps: ['In Hostinger, open Emails, your domain, then Mailboxes.', 'Click the three dots next to the mailbox and choose Third-party app passwords.', 'Click Generate, call it "HQ", and paste the password below.'] },
}

// Some Google accounts have no app passwords. Google's Personal mode lets one person sign in to their own Gmail instead.
export const googleSteps = (mailbox) => {
  const who = mailbox.includes('@') ? `?authuser=${encodeURIComponent(mailbox)}` : ''
  return [
    ['Open the Google setup page', `https://console.cloud.google.com/auth/overview/personal${who}`, 'Check the picture at the top right: it must be this Gmail account.'],
    ['', '', 'Choose Web application. Under Authorized redirect URIs, add this address:'],
    ['', '', 'Accept the terms and click Continue. Copy the client ID and client secret into the boxes below. Google shows the secret only once.'],
    ['Open the Gmail API page', `https://console.cloud.google.com/apis/library/gmail.googleapis.com${who}`, 'and click Enable.'],
  ]
}

// How to send the right emails to the folder HQ reads.
export const FORM_SENDER = 'formresponses@netlify.com'
export const folderSteps = (provider, folder) => ({
  Gmail: ['In Gmail on a computer, click the options icon in the search bar.', `Put words from the subject in Subject, like New roadside call, or ${FORM_SENDER} in From for Netlify forms. Then click Create filter.`, `Tick Apply the label and choose ${folder}. To bring in older emails too, tick the box that applies the filter to matching conversations.`],
  Yahoo: ['In Yahoo Mail, open Settings, More Settings, then Filters.', `Add a filter for words in the subject, like New roadside call, or for the sender ${FORM_SENDER} for Netlify forms.`, `Choose the folder ${folder} and save.`],
  Hostinger: ['Open your mailbox in Hostinger webmail and find Filters in its settings.', `Add a filter for words in the subject, like New roadside call, or for the sender ${FORM_SENDER} for Netlify forms.`, `Have it move those emails to the folder ${folder}.`],
}[provider])

export const MAIN = 'Main business'
// An inbox for the whole business has no single service to look for.
export const isMain = (service = '') => /^main\b/i.test(service.trim())
export const FOLLOW_UP_DAYS = 3

export const byStatus = (emails) => Object.fromEntries(EMAIL_STATUSES.map((s) => [s, emails.filter((e) => e.status === s)]))
// Emails are matched to a business by its address, so one without an address can be missed.
export const noAddress = (partners) => partners.filter((p) => !p.archived && !p.email && p.stage !== 'Churned')
export const lastCheck = (inboxes) => inboxes.filter((i) => i.on).map((i) => i.checked).filter(Boolean).sort().at(-1) || ''

const many = (n, one, more) => `${n} ${n === 1 ? one : more}`
export function summaryOf(emails) {
  const now = byStatus(emails)
  const requests = now['Needs Reply'].filter((e) => e.kind === 'site').length
  const replies = now['Needs Reply'].length - requests
  return [
    requests && `${many(requests, 'new request', 'new requests')} from your websites`,
    replies && `${many(replies, 'email needs', 'emails need')} you`,
    now['Follow Up'].length && `${now['Follow Up'].length} gone quiet, time to follow up`,
    now.Waiting.length && `waiting on ${many(now.Waiting.length, 'answer', 'answers')}`,
  ].filter(Boolean).map((s) => s[0].toUpperCase() + s.slice(1)).join('. ') || 'Nothing new'
}

const same = (a, b) => { const [x, y] = [a, b].map((text) => String(text || '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()); return Boolean(x) && x === y }
// The inbox a website belongs to: one named after the site, then after its niche, then after its trade, so a Plumbing inbox
// covers a water heater site. The main business inbox is never a guess.
export function inboxFor({ name = '', niches = [] }, inboxes) {
  const open = inboxes.filter((inbox) => !isMain(inbox.service))
  const named = (words) => open.find((inbox) => words.some((word) => same(inbox.service, word)))
  return named([name]) || named(niches.map((niche) => niche?.name)) || named(niches.map((niche) => niche?.category)) || null
}
