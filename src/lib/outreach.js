// Who has used up their free leads, and what to say to them. Shared by the Outreach page and the bell.
export const USED_UP = 'Free calls used up'

const onTrial = ({ territories, partners }) => territories.filter((t) => t.stage === 'Live - Free Trial' && t.partnerId && t.given).map((t) => ({ t, p: partners.find((p) => p.id === t.partnerId) })).filter(({ p }) => p && !settled(p))
const contacted = (p) => !['Prospect', 'Free Trial'].includes(p?.stage)
const settled = (p) => p.archived || ['Paying', 'Exclusive', 'Churned'].includes(p.stage)

// The free leads a business is getting now, if any.
export const trialOf = ({ territories }, p) => territories.find((t) => t.partnerId === p.id && t.stage === 'Live - Free Trial' && t.given)
export const running = (data) => onTrial(data).filter(({ t }) => t.sent < t.given)
export const toPitch = (data) => onTrial(data).filter(({ t, p }) => t.sent >= t.given && !contacted(p))
export const waiting = (data) => onTrial(data).filter(({ t, p }) => t.sent >= t.given && contacted(p))

export function pitch({ t, p }, from = '') {
  const [service, city] = t.niche ? [t.niche.toLowerCase(), t.place || t.city] : [t.name.split(' - ')[0].toLowerCase(), t.name.split(' - ')[1] || '']
  const where = city ? ` in ${city}` : ''
  const calls = `${t.sent} free ${service} ${t.sent === 1 ? 'call' : 'calls'}`
  return {
    subject: `Your free ${service} leads${where}`,
    body: `Hi ${p.contact?.split(' ')[0] || 'there'},

We've now sent ${p.company} ${calls}${where}, and that's all of the free ones.

I'd like to keep them coming to you. There are two ways we can do it:

1. A commission on the jobs you close.
2. A flat monthly rate for the calls${where}.

Which one works better for you? Reply here and we can set it up this week.

Thanks${from ? `,\n${from}` : ''}`,
  }
}

export const gmailLink = (to, { subject, body }) => `https://mail.google.com/mail/?${new URLSearchParams({ view: 'cm', fs: '1', to, su: subject, body })}`
export const mailLink = (to, { subject, body }) => `mailto:${encodeURIComponent(to)}?subject=${encodeURIComponent(subject)}&body=${encodeURIComponent(body)}`
