// Website forms run on Netlify Forms. Netlify keeps every request, emails it, and passes it to HQ, which adds it to Clients as a new lead.
import { createHmac, timingSafeEqual } from 'node:crypto'
import { create, list, update } from './airtable.js'
import { SiteError } from './siteRepo.js'
import { claimRequest, readForms, releaseRequest, writeForms } from './siteStore.js'

const EMAIL_ROW = 'Website request email'
const EVENT = 'submission_created'
const FORMS = /^[^\s@<>"']{1,100}@[^\s@<>"']+\.[^\s@<>"'.]{2,}$/
export const isEmail = (value) => typeof value === 'string' && value.length <= 200 && FORMS.test(value)

const emailRow = async () => (await list('Connections')).find((row) => row.fields.Name === EMAIL_ROW)
export const readEmail = async () => (await emailRow())?.fields.Key || ''
async function saveEmail(email) {
  const there = await emailRow()
  await (there ? update('Connections', there.id, { Key: email }) : create('Connections', [{ Name: EMAIL_ROW, Key: email }]))
}

// The address Netlify sends requests to carries a key that only HQ can make, so nobody else can add leads.
const requestKey = (netlifyId) => createHmac('sha256', process.env.SESSION_SECRET).update(`website requests ${netlifyId}`).digest('hex')
export function keyFits(netlifyId, key) {
  const [mine, theirs] = [requestKey(netlifyId), String(key)].map((value) => Buffer.from(value))
  return mine.length === theirs.length && timingSafeEqual(mine, theirs)
}
const requestUrl = (origin, netlifyId) => `${process.env.URL || origin}/api/form-lead?site=${netlifyId}&key=${requestKey(netlifyId)}`

// New Netlify projects ignore forms until this is switched on. It has to happen before the pages go up.
export const allowForms = (netlify, netlifyId) => netlify(`/sites/${netlifyId}`, { method: 'PATCH', body: JSON.stringify({ processing_settings: { ignore_html_forms: false } }) })

// Makes sure requests reach HQ and the right email address. `own` is an address just for this website.
// HQ only removes an email notification that it made itself.
export async function connectForms(netlify, netlifyId, { origin, own = '' }) {
  const email = own || await readEmail()
  const before = await readForms(netlifyId) || {}
  const hooks = (await netlify(`/hooks?site_id=${netlifyId}`)).filter((hook) => hook.event === EVENT)
  const add = (type, data) => netlify(`/hooks?site_id=${netlifyId}`, { method: 'POST', body: JSON.stringify({ site_id: netlifyId, type, event: EVENT, data }) })

  const url = requestUrl(origin, netlifyId)
  if (!hooks.some((hook) => hook.type === 'url' && hook.data?.url === url && !hook.disabled)) await add('url', { url })

  const state = { on: true, own, email, emailHook: before.emailHook || '' }
  let warning = ''
  const sameEmail = (hook) => hook.type === 'email' && hook.data?.email?.toLowerCase() === email.toLowerCase()
  if (email && !hooks.some(sameEmail)) {
    try { state.emailHook = (await add('email', { email })).id } catch (error) {
      if (error.status !== 422) throw error
      state.email = before.email || ''
      warning = `Netlify did not accept ${email} for requests. Use the email you sign in to Netlify with, or add this one to your Netlify team. Requests still reach Clients.`
    }
  }
  // The old address stops only once the new one is in place.
  const old = before.emailHook && hooks.find((hook) => hook.id === before.emailHook)
  if (old && !warning && !sameEmail(old)) {
    await netlify(`/hooks/${old.id}`, { method: 'DELETE' })
    if (state.emailHook === old.id) state.emailHook = ''
  }
  await writeForms(netlifyId, state)
  return { email: state.email, warning }
}

const host = (value) => String(value || '').replace(/^https?:\/\/(www\.)?/i, '').replace(/\/.*$/, '').toLowerCase()

// Every website in HQ with the Netlify project behind it, also when its project ID was never typed in.
async function projects(netlify) {
  const [sites, all] = await Promise.all([list('Sites'), netlify('/sites?per_page=100')])
  return sites.map((row) => {
    const f = row.fields
    const hosts = [f['Custom Domain'], f['Netlify URL']].map(host).filter(Boolean)
    const netlifyId = f['Netlify Site ID'] || all.find((item) => [item.custom_domain, item.url, item.ssl_url, `${item.name}.netlify.app`].some((name) => name && hosts.includes(host(name))))?.id || ''
    return { id: row.id, name: f['Site Name'] || 'Website', netlifyId }
  })
}

export async function formsOverview(netlify) {
  return Promise.all((await projects(netlify)).map(async ({ id, name, netlifyId }) => {
    if (!netlifyId) return { id, name, found: false }
    try {
      const [forms, state] = await Promise.all([netlify(`/sites/${netlifyId}/forms`), readForms(netlifyId)])
      return { id, name, found: true, forms: forms.length, requests: forms.reduce((sum, form) => sum + (form.submission_count || 0), 0), on: Boolean(state?.on), email: state?.email || '' }
    } catch { return { id, name, found: false } }
  }))
}

export async function turnOn(netlify, siteId, origin) {
  const site = (await projects(netlify)).find((item) => item.id === siteId)
  if (!site?.netlifyId) throw new SiteError('HQ could not find this website in your Netlify account.')
  return connectForms(netlify, site.netlifyId, { origin, own: (await readForms(site.netlifyId))?.own })
}

// Saves the address and moves every website that uses it. A website with its own address keeps it.
export async function changeEmail(netlify, email, origin) {
  await saveEmail(email)
  if (!netlify) return []
  const warnings = []
  for (const { name, netlifyId } of await projects(netlify)) {
    const state = netlifyId && await readForms(netlifyId)
    if (!state?.on || state.own) continue
    try {
      const { warning } = await connectForms(netlify, netlifyId, { origin })
      if (warning) return [warning]
    } catch { warnings.push(`${name} still uses the old address. Save again in a minute.`) }
  }
  return warnings
}

const line = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
const skip = /^(ip|user_agent|referrer|subject|bot-field|form-name|g-recaptcha-response)$/i
const known = {
  name: /^(your |full |first )?name$/i, phone: /^(your )?(phone|phone number|telephone|tel|mobile)$/i, email: /^(your )?e-?mail( address)?$/i,
  city: /^(your )?city$/i, service: /^(service|service needed|project type)$/i, page: /^page$/i,
  request: /^(request|message|details|project description|description|comments?|notes?)$/i,
}

// Websites name their boxes differently. What HQ does not recognise goes in the notes, so nothing is lost.
export function readSubmission(body) {
  const found = {}
  const rest = []
  for (const [key, value] of Object.entries(body?.data || {}).slice(0, 60)) {
    if (skip.test(key) || value === null || value === '' || (typeof value === 'object' && !Array.isArray(value))) continue
    const label = key.replace(/[_-]+/g, ' ').trim()
    const field = Object.keys(known).find((name) => known[name].test(label))
    if (field && !found[field]) found[field] = field === 'request' ? String(value).trim().slice(0, 1500) : line(value, 200)
    else rest.push(`${line(label, 60)}: ${line(value, 300)}`)
  }
  return { ...found, rest }
}

export async function addLead(netlifyId, body) {
  const id = line(body.id, 60)
  if (!/^[\w-]{8,60}$/.test(id)) throw new SiteError('Not a form request.')
  // Netlify may send the same request again. It becomes one lead.
  if (!await claimRequest(id)) return false
  const from = host(body.site_url)
  try {
    const site = (await list('Sites')).find(({ fields: f }) => f['Netlify Site ID'] === netlifyId || (from && [f['Custom Domain'], f['Netlify URL']].map(host).includes(from)))?.fields['Site Name'] || from || 'your website'
    const { name = '', phone = '', email = '', city = '', service = '', page = '', request = '', rest } = readSubmission(body)
    const who = name || phone || email || 'Website visitor'
    await create('Opportunities', [{
      Opportunity: `${who} - ${service || 'Website request'}`, Pipeline: 'Customer Leads', Stage: 'New Lead', 'Contact Name': who,
      ...(phone && { 'Contact Phone': phone }), ...(isEmail(email) && { 'Contact Email': email }), ...(service && { Service: service }),
      Notes: [city && `City: ${city}`, `Request from ${line(site, 90)}${page && `, page ${page}`}`, ...rest, request && `\n${request}`].filter(Boolean).join('\n'),
    }])
    return true
  } catch (error) {
    await releaseRequest(id)
    throw error
  }
}
