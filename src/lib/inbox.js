// Email conversations with partners, one inbox per service.
export const EMAIL_STATUSES = ['Needs Reply', 'Follow Up', 'Waiting', 'Done']
export const TAB_NAMES = { 'Needs Reply': 'Needs your reply', 'Follow Up': 'Time to follow up', Waiting: 'Waiting on them', Done: 'Done' }
export const emailTone = { 'Needs Reply': 'red', 'Follow Up': 'gold', Done: 'green' }
export const COLORS = ['#c4122f', '#5b8def', '#d6b36a', '#3fbf7f', '#b07cf0', '#f08a4b']

// The only emails HQ keeps. Anything that fits none of these stays in the mailbox and is never saved.
export const KINDS = {
  site: { name: 'Site requests', what: 'New requests from the forms on your websites (sent by Netlify)' },
  partner: { name: 'Partners', what: 'Leads and partners for one of your services' },
  business: { name: 'Overall business', what: 'Mail about your LLC, websites, phone numbers and the business itself' },
}

// Where each kind of inbox lives, and how to get the password HQ needs.
export const PROVIDERS = {
  Gmail: { hint: 'you@gmail.com', secret: 'App password', where: 'https://myaccount.google.com/apppasswords', steps: ['Turn on 2-Step Verification in your Google account.', 'Open App passwords and make one called "HQ".', 'Paste the 16 letters below.'] },
  Yahoo: { hint: 'you@yahoo.com', secret: 'App password', where: 'https://login.yahoo.com/account/security', steps: ['Open Account Security in Yahoo.', 'Click Create app password and call it "HQ".', 'Paste the password it gives you below.'] },
  Hostinger: { hint: 'partners@yourdomain.com', secret: 'Mailbox password', where: 'https://hpanel.hostinger.com/', steps: ['Use the password of that mailbox, not your Hostinger login.', 'If you forgot it, reset it in hPanel under Emails.'] },
}

export const byStatus = (emails) => Object.fromEntries(EMAIL_STATUSES.map((s) => [s, emails.filter((e) => e.status === s)]))
// Emails are matched to a business by its address, so one without an address can be missed.
export const noAddress = (partners) => partners.filter((p) => !p.archived && !p.email && p.stage !== 'Churned')
export const lastCheck = (inboxes) => inboxes.filter((i) => i.on).map((i) => i.checked).filter(Boolean).sort().at(-1) || ''
