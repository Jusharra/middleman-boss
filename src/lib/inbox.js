// Email conversations with partners. The email check writes them to Airtable; these pages only show them.
export const EMAIL_STATUSES = ['Needs Reply', 'Follow Up', 'Waiting', 'Done']
export const TAB_NAMES = { 'Needs Reply': 'Needs your reply', 'Follow Up': 'Time to follow up', Waiting: 'Waiting on them', Done: 'Done' }
export const emailTone = { 'Needs Reply': 'red', 'Follow Up': 'gold', Done: 'green' }

export const byStatus = (emails) => Object.fromEntries(EMAIL_STATUSES.map((s) => [s, emails.filter((e) => e.status === s)]))
// Emails are matched to a business by its address, so one without an address can be missed.
export const noAddress = (partners) => partners.filter((p) => !p.archived && !p.email && p.stage !== 'Churned')
export const lastCheck = (inboxes) => inboxes.filter((i) => i.on).map((i) => i.checked).filter(Boolean).sort().at(-1) || ''
