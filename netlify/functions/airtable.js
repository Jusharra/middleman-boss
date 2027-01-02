// The site's only door to Airtable. The token stays here and never reaches the browser.
// Refuses every request unless it carries a valid GitHub sign-in (see auth.js).
//   GET  /api/data  -> everything the pages show
//   POST /api/data  -> one change: { action: one of the names in `actions` below, ... }
import { getUser } from '../lib/session.js'
import { AirtableError, configured, create, list, remove, removeAll, update, updateAll } from '../lib/airtable.js'
import { day, shape } from '../lib/shape.js'
import { LEAD_STAGES, SITE_STATUSES } from '../../src/lib/stages.js'
import { DEAL_STAGES, SOURCES, WON } from '../../src/lib/partners.js'
import { USED_UP } from '../../src/lib/outreach.js'
import { CRITERIA, MAX_NICHES, NICHE_STATUSES, URGENCIES } from '../../src/lib/niches.js'
import { LISTING_STATUSES } from '../../src/lib/listings.js'
import { randomBytes } from 'node:crypto'
import { activeDeal, jobShare } from '../lib/jobs.js'
import { CRMS } from '../../src/lib/jobs.js'
import { DUE_DAYS, MODELS, has } from '../../src/lib/billing.js'
import { webAddress } from '../../src/lib/url.js'
import { e164, pretty } from '../../src/lib/voice.js'

export const config = { path: '/api/data' }

const TABLES = ['Niches', 'Cities', 'Sites', 'Territories', 'Partners', 'Agreements', 'Opportunities', 'Phone Numbers', 'Activities', 'Revenue Ledger', 'Inboxes', 'Google Listings']
const MAX_CALLS = 1000
const MAX_EMAILS = 300
const MAX_IMPORT = 200
const MAX_IDS = 100

const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })
const isId = (v) => /^rec[A-Za-z0-9]{14}$/.test(v)
const text = (v, max = 200) => String(v ?? '').trim().slice(0, max)

const email = (v) => (/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(text(v)) ? text(v) : '')

// Notes when a number goes to another partner, so the calls before that stay out of their list and their invoices.
const givenAt = (fields, there) => (!fields.Partner || fields.Partner[0] === there?.fields.Partner?.[0] ? {} : { 'Given At': fields.Partner.length ? new Date().toISOString() : null })

// Updates a number's Airtable record, or makes one for a number that only CallFire knows.
async function saveNumber(phone, fields, numbers) {
  const there = (numbers || (await list('Phone Numbers'))).find((r) => e164(r.fields['Tracking Number']) === phone)
  Object.assign(fields, givenAt(fields, there))
  await (there ? update('Phone Numbers', there.id, fields) : create('Phone Numbers', [{ 'Tracking Number': pretty(phone), Provider: 'CallFire', ...fields }]))
}

const phoneText = (v) => (e164(v) ? pretty(v) : text(v, 40))
const badIds = (ids) => !Array.isArray(ids) || !ids.length || ids.length > MAX_IDS || !ids.every(isId)

const partnerFields = (r) => ({
  Company: text(r.company), 'Contact Name': text(r.contact), Phone: phoneText(r.phone) || null, Email: email(r.email) || null,
  Industry: text(r.industry, 60), Trade: text(r.trade, 60) ? [text(r.trade, 60)] : [], Services: Array.isArray(r.serviceIds) ? r.serviceIds.filter(isId).slice(0, 20) : [], City: text(r.city, 100), 'Deal Value': Math.max(0, Number(r.value) || 0),
  Source: SOURCES.includes(r.source) ? r.source : null, Notes: text(r.notes, 5000),
})

const alike = (a, b) => a?.trim().toLowerCase() === b.toLowerCase()

// Finds a service in the Niches table, or adds it with its industry and trade.
async function serviceRow({ industry, trade, name }) {
  const [i, t, n] = [text(industry, 60), text(trade, 60), text(name, 80)]
  if (!i || !t || !n) return null
  const all = await list('Niches')
  // Keeps the spelling that is already in use, so "plumbing" and "Plumbing" stay one trade.
  const known = (field, v) => all.find((r) => alike(r.fields[field], v))?.fields[field] || v
  const labels = { industry: known('Industry', i), trade: known('Category', t), service: known('Niche', n) }
  const there = all.find((r) => alike(r.fields.Niche, n) && alike(r.fields.Category, t))
  return { ...labels, id: there?.id || (await create('Niches', [{ Niche: labels.service, Industry: labels.industry, Category: labels.trade }], true))[0] }
}

// Once someone pays, their free trial is over: their area and phone number become paid ones.
async function endTrials(ids) {
  const mine = (field) => (r) => r.fields[field]?.some((id) => ids.includes(id))
  const [territories, numbers] = await Promise.all([list('Territories'), list('Phone Numbers')])
  await updateAll('Territories', territories.filter((r) => r.fields.Stage === 'Live - Free Trial').filter(mine('Current Partner')).map((r) => r.id), { Stage: 'Live - Paid' })
  await updateAll('Phone Numbers', numbers.filter((r) => r.fields.Status === 'Assigned - Trial').filter(mine('Partner')).map((r) => r.id), { Status: 'Assigned - Paid' })
}

const actions = {
  // Adds a partner, or edits the one with this id.
  async savePartner({ id, stage, siteId, fresh, ...r }) {
    if (id && !isId(id)) return 'Unknown partner'
    if (siteId && !isId(siteId)) return 'Unknown website'
    if (!text(r.company)) return 'Type the business name'
    if (text(r.email) && !email(r.email)) return 'That email does not look right'
    if (text(r.phone) && !e164(r.phone)) return 'That phone needs 10 digits'
    if (!DEAL_STAGES.includes(stage)) return 'Unknown stage'
    if (fresh) {
      const made = await serviceRow(fresh)
      if (!made) return 'Fill in the industry, trade and service'
      Object.assign(r, { industry: made.industry, trade: made.trade, serviceIds: [made.id] })
    }
    const fields = { ...partnerFields(r), Stage: stage, ...(siteId !== undefined && { Site: siteId ? [siteId] : [] }) }
    if (!id) return void (await create('Partners', [{ ...fields, 'Stage Entered': day(new Date()) }], true))
    await update('Partners', id, fields, true)
    if (WON.includes(stage)) await endTrials([id])
  },

  async addPartners({ rows }) {
    if (!Array.isArray(rows) || !rows.length) return 'That file has no businesses in it'
    if (rows.length > MAX_IDS) return `Import up to ${MAX_IDS} at a time`
    if (rows.some((r) => !text(r?.company))) return 'Every row needs a business name'
    const today = day(new Date())
    await create('Partners', rows.map((r) => ({ ...partnerFields(r), Stage: DEAL_STAGES.includes(r.stage) ? r.stage : 'Prospect', 'Stage Entered': today })), true)
  },

  async movePartners({ ids, stage }) {
    if (badIds(ids) || !DEAL_STAGES.includes(stage)) return 'Unknown partner or stage'
    await updateAll('Partners', ids, { Stage: stage })
    if (WON.includes(stage)) await endTrials(ids)
  },

  // How a partner pays. They have one active deal at a time, and saving again changes it.
  async saveDeal({ id, deal }) {
    if (!isId(id)) return 'Unknown partner'
    const d = deal || {}
    const n = (k, max) => (Number.isFinite(Number(d[k])) && Number(d[k]) >= 0 && Number(d[k]) <= max ? Number(d[k]) : NaN)
    const v = { fee: n('fee', 10000), pct: n('pct', 100), margin: n('margin', 100), flat: n('flat', 100000), seconds: n('seconds', 3600), repeat: n('repeat', 365) }
    if (!Object.hasOwn(MODELS, d.type)) return 'Pick how they pay you'
    if (Object.values(v).some(Number.isNaN)) return 'One of the numbers does not look right'
    if (!Object.hasOwn(DUE_DAYS, d.due)) return 'Pick how long they have to pay'
    if (!/^\d{4}-\d{2}-\d{2}$/.test(d.start) || Number.isNaN(Date.parse(d.start))) return 'Pick the day billing starts'
    const set = { call: v.fee, commission: v.pct, flat: v.flat }
    if (d.type === 'mix' ? Object.values(set).filter(Boolean).length < 2 : !set[d.type]) return d.type === 'mix' ? 'A mix needs at least two of the three amounts' : 'Type the amount they pay'
    if (has(d, 'commission') && v.pct && d.base === 'profit' && !v.margin) return 'Type the profit you agreed to assume'
    const [partners, deals] = await Promise.all([list('Partners'), list('Agreements')])
    const partner = partners.find((r) => r.id === id)
    if (!partner) return 'That partner is no longer on the list'
    const fields = {
      Model: MODELS[d.type], 'Per-Call Fee': has(d, 'call') ? v.fee : null, 'Commission %': has(d, 'commission') ? v.pct / 100 : null, 'Retainer / Month': has(d, 'flat') ? v.flat : null,
      'Commission From': d.base === 'profit' ? 'profit' : 'price', 'Assumed Profit %': v.margin / 100, 'Min Call Seconds': v.seconds, 'Repeat Days': v.repeat, 'Days To Pay': Number(d.due), 'Start Date': d.start,
    }
    const now = deals.find((r) => r.fields.Partner?.includes(id) && r.fields.Status === 'Active')
    await (now ? update('Agreements', now.id, fields) : create('Agreements', [{ Agreement: `${partner.fields.Company} deal`, Partner: [id], Status: 'Active', ...fields }]))
  },

  // A finished job that came from you, with its total. jobId is a client's job that is already in HQ.
  async addJob({ partnerId, jobId, name, what, total, date }) {
    if (!isId(partnerId) || (jobId && !isId(jobId))) return 'Unknown partner or job'
    const price = Number(total)
    if (!(price > 0) || price > 1000000) return 'Type what the customer paid'
    if (!/^\d{4}-\d{2}-\d{2}$/.test(date) || Number.isNaN(Date.parse(date))) return 'Pick the day it was finished'
    if (!jobId && (!text(what) || !text(name))) return 'Type the customer and what the job was'
    const [partners, deals, all] = await Promise.all([list('Partners'), list('Agreements'), list('Opportunities')])
    if (!partners.some((r) => r.id === partnerId)) return 'That partner is no longer on the list'
    const old = all.find((r) => r.id === jobId)?.fields
    if (jobId && (!old || old['Commission Payment'] === 'Paid')) return 'That job is already settled or no longer on the list'
    const fields = { Partner: [partnerId], 'Final Job Value': price, 'Job Status': 'Done', 'Job Date': date, 'Commission Payment': 'Unpaid', 'Commission %': jobShare(activeDeal(deals, partnerId)), ...(text(what) && { 'Job Description': text(what, 500) }) }
    // A client's own stage is left alone when they have already paid.
    if (jobId) return void (await update('Opportunities', jobId, { ...fields, ...(!['Paid', 'Won'].includes(old.Stage) && { Stage: 'Job Done' }) }))
    const who = text(name, 100)
    await create('Opportunities', [{ Opportunity: `${who} - ${text(what, 100)}`, Pipeline: 'Customer Leads', Stage: 'Job Done', 'Contact Name': who, Service: text(what, 100), ...fields }])
  },

  async saveCrm({ id, crm }) {
    if (!isId(id)) return 'Unknown partner'
    if (crm && !Object.hasOwn(CRMS, crm)) return 'Pick one from the list'
    await update('Partners', id, { CRM: crm || null })
  },

  // A new link replaces the old one, so the old one stops working.
  async checkInLink({ id, on }) {
    if (!isId(id)) return 'Unknown partner'
    await update('Partners', id, { 'Check-in Key': on ? randomBytes(24).toString('base64url') : null })
  },

  async archivePartners({ ids, archived }) {
    if (badIds(ids)) return 'Unknown partner'
    await updateAll('Partners', ids, { Archived: archived === true })
  },

  async deletePartners({ ids }) {
    if (badIds(ids)) return 'Unknown partner'
    await removeAll('Partners', ids)
  },

  async assignSite({ id, siteId }) {
    if (!isId(id) || (siteId && !isId(siteId))) return 'Unknown partner or website'
    await update('Partners', id, { Site: siteId ? [siteId] : [] })
  },

  // Keeps a record of an email, call, meeting or note, and can move the partner along at the same time.
  async logPartner({ id, type, what, note, date, stage }) {
    if (!isId(id) || !['Email', 'Call', 'Meeting', 'Note'].includes(type)) return 'Unknown partner'
    const at = date ? new Date(date) : new Date()
    if (Number.isNaN(at.getTime())) return 'Pick a day and time'
    if (stage && !DEAL_STAGES.includes(stage)) return 'Unknown stage'
    if (!text(what)) return 'Write something first'
    await create('Activities', [{ Activity: text(what), Type: type, Date: at.toISOString(), Partner: [id], Done: type !== 'Meeting', ...(text(note) && { 'Next Step': text(note, 1000).replace(/\s+/g, ' ') }) }])
    if (stage) await update('Partners', id, { Stage: stage })
  },

  // A city, or an area in a city, worth looking at.
  async addArea({ service, fresh, place, target, note }) {
    const where = text(place, 100)
    if (!where) return 'Type the city or area'
    const niche = fresh ? await serviceRow(fresh) : isId(service) && (await list('Niches')).filter((r) => r.id === service).map((r) => ({ id: r.id, service: r.fields.Niche }))[0]
    if (!niche) return fresh ? 'Fill in the industry, trade and service' : 'Pick the service'
    const name = `${niche.service} - ${where}`
    if ((await list('Territories')).some((r) => r.fields.Territory?.trim().toLowerCase() === name.toLowerCase())) return 'That area is already on the list'
    await create('Territories', [{ Territory: name, Stage: 'Research', Niche: [niche.id], ...(Number(target) > 0 && { 'Target Monthly Revenue': Number(target) }), ...(text(note) && { Notes: text(note, 2000) }) }])
  },

  async deleteArea({ id }) {
    if (!isId(id)) return 'Unknown area'
    const area = (await list('Territories')).find((r) => r.id === id)?.fields
    if (!area) return 'That area is no longer on the list'
    if (area.Stage !== 'Research' || area['Current Partner']?.length) return 'Only areas you are still looking at can be removed'
    await remove('Territories', id)
  },

  // Puts a partner on free leads: from now on, answered calls to this number count toward their free ones.
  async startTrial({ number, territoryId, territoryName, partnerId, company, contact, partnerEmail, partnerPhone, free }) {
    const phone = e164(number)
    const name = text(territoryName)
    const firm = text(company)
    const mail = email(partnerEmail)
    const count = Number(free)
    if (!phone) return 'Pick a phone number'
    if (territoryId ? !isId(territoryId) : !name) return 'Pick the service and city'
    if (partnerId ? !isId(partnerId) : !firm) return 'Pick a partner or type the company name'
    if (text(partnerEmail) && !mail) return 'That email does not look right'
    if (text(partnerPhone) && !e164(partnerPhone)) return 'That partner phone needs 10 digits'
    if (!Number.isInteger(count) || count < 1 || count > 50) return 'Give between 1 and 50 free leads'

    const [territories, partners, numbers] = await Promise.all(['Territories', 'Partners', 'Phone Numbers'].map((t) => list(t)))
    const live = (r) => r?.fields.Stage?.startsWith('Live')
    const territory = territories.find((r) => (territoryId ? r.id === territoryId : r.fields.Territory?.trim().toLowerCase() === name.toLowerCase()))
    const line = numbers.find((r) => e164(r.fields['Tracking Number']) === phone)
    if (territoryId && !territory) return 'That service and city is no longer on the list'
    if (live(territory)) return 'That service and city already has a partner'
    if (territories.some((r) => live(r) && line?.fields.Territory?.includes(r.id))) return 'That number is already sending leads to a partner'

    const known = partners.find((r) => (partnerId ? r.id === partnerId : r.fields.Company?.trim().toLowerCase() === firm.toLowerCase()))
    if (partnerId && !known) return 'That partner is no longer on the list'
    const details = { ...(text(contact) && { 'Contact Name': text(contact) }), ...(mail && { Email: mail }), ...(text(partnerPhone) && { Phone: pretty(partnerPhone) }), Stage: 'Free Trial' }
    if (known) await update('Partners', known.id, details)
    const partner = known?.id || (await create('Partners', [{ Company: firm, ...details }]))[0]

    const now = new Date()
    const plan = {
      Stage: 'Live - Free Trial', 'Current Partner': [partner], 'Trial Start': day(now), 'Count Calls From': now.toISOString(),
      'Free Calls Allowed': (territory?.fields['Free Calls Used'] || 0) + count, 'Trial Used Up': false,
    }
    const site = line?.fields.Site
    if (territory) await update('Territories', territory.id, plan)
    const area = territory?.id || (await create('Territories', [{ Territory: name, ...(site && { Site: site }), ...plan }]))[0]
    await saveNumber(phone, { Territory: [area], Partner: [partner], Status: 'Assigned - Trial', 'Assigned On': day(now) }, numbers)
  },

  async savePartnerContact({ id, partnerEmail, partnerPhone }) {
    if (!isId(id)) return 'Unknown partner'
    if (text(partnerEmail) && !email(partnerEmail)) return 'That email does not look right'
    if (text(partnerPhone) && !e164(partnerPhone)) return 'That phone needs 10 digits'
    await update('Partners', id, { Email: email(partnerEmail) || null, Phone: text(partnerPhone) ? pretty(partnerPhone) : null })
  },

  // Keeps a record that Jusharra wrote to or called a partner, and closes the reminder.
  async logOutreach({ partnerId, territoryId, type, subject }) {
    if (!isId(partnerId) || !isId(territoryId) || !['Email', 'Call'].includes(type)) return 'Unknown partner'
    const [territories, tasks] = await Promise.all([list('Territories'), list('Activities')])
    const area = territories.find((r) => r.id === territoryId)?.fields.Territory || ''
    await create('Activities', [{ Activity: type === 'Email' ? `Emailed: ${text(subject)}` : `Called about ${area}`, Type: type, Date: new Date().toISOString(), Partner: [partnerId], Done: true }])
    await update('Partners', partnerId, { Stage: 'Pitched' })
    for (const t of tasks.filter((r) => !r.fields.Done && r.fields.Activity === `${USED_UP}: ${area}`)) await update('Activities', t.id, { Done: true })
  },

  // Done hides a conversation until the next new message in it.
  async markEmail({ id, done }) {
    if (!isId(id)) return 'Unknown email'
    await update('Emails', id, { Status: done === true ? 'Done' : 'Needs Reply' })
  },

  // Says who a conversation is with, and keeps their address if there was none.
  async linkEmail({ id, partnerId }) {
    if (!isId(id) || !isId(partnerId)) return 'Unknown email or partner'
    const [emails, partners] = await Promise.all([list('Emails'), list('Partners')])
    const mail = emails.find((r) => r.id === id)?.fields
    const partner = partners.find((r) => r.id === partnerId)?.fields
    if (!mail || !partner) return 'That email or partner is no longer on the list'
    await update('Emails', id, { Partner: [partnerId] })
    if (!partner.Email && email(mail['From Email'])) await update('Partners', partnerId, { Email: email(mail['From Email']) })
  },

  async moveLead({ id, stage }) {
    if (!isId(id) || !LEAD_STAGES.includes(stage)) return 'Unknown job or stage'
    await update('Opportunities', id, { Stage: stage })
  },

  async addLeads({ rows }) {
    if (!Array.isArray(rows) || !rows.length) return 'That file has no clients in it'
    if (rows.length > MAX_IMPORT) return `Import up to ${MAX_IMPORT} clients at a time`
    await create('Opportunities', rows.map((r) => {
      const name = text(r.name) || 'Imported client'
      const service = text(r.service)
      const value = Number(r.value)
      return {
        Opportunity: service ? `${name} - ${service}` : name,
        Pipeline: 'Customer Leads',
        Stage: LEAD_STAGES.includes(r.stage) ? r.stage : 'New Lead',
        'Contact Name': name,
        ...(service && { Service: service }),
        ...(text(r.phone) && { 'Contact Phone': text(r.phone, 40) }),
        ...(text(r.email) && { 'Contact Email': text(r.email) }),
        ...(value > 0 && { Value: value }),
        ...(text(r.city) && { Notes: `City: ${text(r.city).replace(/\s+/g, ' ')}` }),
      }
    }))
  },

  // Adds a website, or edits the one with this id.
  async saveSite({ id, name, url, repo, status, note, counts }) {
    const site = text(name)
    const address = webAddress(url)
    const code = webAddress(repo)
    if (id && !isId(id)) return 'Unknown website'
    if (!site) return 'Give the website a name'
    if (text(url) && !address) return 'That web address does not look right'
    if (text(repo) && !code) return 'That GitHub link does not look right'
    if (!SITE_STATUSES.includes(status) && !(id && status === 'Not set')) return 'Unknown status'

    const sites = await list('Sites')
    const now = sites.find((r) => r.id === id)?.fields
    if (id && !now) return 'That website is no longer on the list'
    const same = (f) => f['Site Name']?.trim().toLowerCase() === site.toLowerCase() || (address && [f['Custom Domain'], f['Netlify URL']].some((u) => u && webAddress(u) === address))
    if (sites.some((r) => r.id !== id && same(r.fields))) return 'That website is already on the list'

    const fields = {
      'Site Name': site,
      'GitHub Repo': code || null,
      ...(status !== 'Not set' && { Status: status }),
      Notes: text(note, 5000),
      'Outside The 10': counts === false,
    }
    // The pages show the custom domain first, so a new Netlify address has to replace it. An unchanged address is left alone.
    if (address !== webAddress(now?.['Custom Domain'] || now?.['Netlify URL'])) {
      const netlify = address && new URL(address).hostname.endsWith('.netlify.app')
      fields['Custom Domain'] = netlify ? null : address || null
      if (netlify || !address) fields['Netlify URL'] = address || null
    }
    await (id ? update('Sites', id, fields) : create('Sites', [fields]))
  },

  async deleteSite({ id }) {
    if (!isId(id)) return 'Unknown website'
    await remove('Sites', id)
  },

  // Adds a niche, or edits the one with this id. The Partners menus use the same list.
  async saveNiche({ id, name, industry, category, status, urgency, ticket, typical, season, siteId, note, scores }) {
    const [service, i, t] = [text(name, 80), text(industry, 60), text(category, 60)]
    if (id && !isId(id)) return 'Unknown niche'
    if (siteId && !isId(siteId)) return 'Unknown website'
    if (!i || !t || !service) return 'Fill in the industry, trade and service'
    if (!Object.hasOwn(NICHE_STATUSES, status)) return 'Unknown status'
    if (urgency && !Object.hasOwn(URGENCIES, urgency)) return 'Unknown answer for how soon customers need it'
    const all = await list('Niches')
    if (id && !all.some((r) => r.id === id)) return 'That niche is no longer on the list'
    if (all.some((r) => r.id !== id && alike(r.fields.Niche, service))) return 'That niche is already on the list'
    const known = (field, v) => all.find((r) => r.id !== id && alike(r.fields[field], v))?.fields[field] || v
    const fields = {
      Niche: service, Industry: known('Industry', i), Category: known('Category', t), Status: status, Urgency: urgency || null,
      'Avg Ticket': Math.max(0, Number(ticket) || 0) || null, 'Typical Ticket': text(typical, 60), 'Peak Season': text(season, 100), Site: siteId ? [siteId] : [], Notes: text(note, 5000),
      ...Object.fromEntries(CRITERIA.map(([key, field]) => [field, [1, 2, 3, 4, 5].includes(scores?.[key]) ? scores[key] : null])),
    }
    await (id ? update('Niches', id, fields, true) : create('Niches', [fields], true))
  },

  // Adds niches from a spreadsheet as drafts to consider. Names on the list already are left out. Research never starts from here.
  async importNiches({ rows }) {
    if (!Array.isArray(rows) || !rows.length) return 'There are no new niches in that file'
    if (rows.length > MAX_NICHES) return `Import up to ${MAX_NICHES} niches at a time`
    const all = await list('Niches')
    const seen = new Map()
    const known = (field, v) => {
      const key = `${field}|${v.toLowerCase()}`
      if (!seen.has(key)) seen.set(key, all.find((r) => alike(r.fields[field], v))?.fields[field] || v)
      return seen.get(key)
    }
    const names = new Set(all.map((r) => text(r.fields.Niche).toLowerCase()))
    const fresh = rows.map((row) => ({ ...row, name: text(row?.name, 80) })).filter(({ name }) => name && !names.has(name.toLowerCase()) && names.add(name.toLowerCase()))
    if (!fresh.length) return 'Those niches are already on the list'
    await create('Niches', fresh.map(({ name, industry, category, typical, ticket, note }) => ({
      Niche: name, Status: 'Researching', ...(text(industry, 60) && { Industry: known('Industry', text(industry, 60)) }), ...(text(category, 60) && { Category: known('Category', text(category, 60)) }),
      ...(text(typical, 60) && { 'Typical Ticket': text(typical, 60) }), ...(Number(ticket) > 0 && { 'Avg Ticket': Number(ticket) }), ...(text(note, 5000) && { Notes: text(note, 5000) }),
    })), true)
  },

  async moveNiche({ id, status }) {
    if (!isId(id) || !Object.hasOwn(NICHE_STATUSES, status)) return 'Unknown niche or status'
    await update('Niches', id, { Status: status })
  },

  async deleteNiche({ id }) {
    if (!isId(id)) return 'Unknown niche'
    const [areas, partners] = await Promise.all([list('Territories'), list('Partners')])
    if (areas.some((r) => r.fields.Niche?.includes(id)) || partners.some((r) => r.fields.Services?.includes(id))) return 'Businesses or cities still use that niche'
    await remove('Niches', id)
  },

  // Adds a Google listing, or edits the one with this id.
  async saveListing({ id, name, url, account, status, note }) {
    const title = text(name)
    const link = webAddress(url)
    if (id && !isId(id)) return 'Unknown listing'
    if (!title) return 'Type the business name'
    if (text(url) && !link) return 'That link does not look right'
    if (!Object.hasOwn(LISTING_STATUSES, status) && !(id && status === 'Not set')) return 'Unknown status'
    const fields = { 'Listing Name': title, 'Listing URL': link || null, 'Google Account': text(account), Notes: text(note, 5000), ...(status !== 'Not set' && { Verification: status }) }
    await (id ? update('Google Listings', id, fields) : create('Google Listings', [fields]))
  },

  async deleteListing({ id }) {
    if (!isId(id)) return 'Unknown listing'
    await remove('Google Listings', id)
  },

  // Says which website and partner a number belongs to. A number that only CallFire knows (no id) gets its Airtable record here.
  async assignNumber({ id, number, siteId, partnerId, status, forwardTo, whisper }) {
    if ((id && !isId(id)) || (partnerId && !isId(partnerId)) || (siteId && !isId(siteId))) return 'Unknown number, website or partner'
    const phone = e164(number)
    if (!id && !phone) return 'Unknown number'
    const assigned = ['Assigned - Trial', 'Assigned - Paid'].includes(status)
    const fields = {
      Partner: partnerId ? [partnerId] : [],
      Status: status === 'Retired' ? 'Retired' : partnerId ? (assigned ? status : 'Assigned - Trial') : 'Available',
      ...(siteId !== undefined && { Site: siteId ? [siteId] : [] }),
      ...(forwardTo !== undefined && { 'Forwards To': text(forwardTo, 40) }),
      ...(whisper !== undefined && { 'Whisper Message': text(whisper, 500) }),
    }
    if (id) return void (await update('Phone Numbers', id, { ...fields, ...givenAt(fields, (await list('Phone Numbers')).find((r) => r.id === id)) }))
    await saveNumber(phone, fields)
  },
}

export default async (req) => {
  if (!getUser(req)) return json({ error: 'Not signed in' }, 401)
  if (!configured()) return json({ error: 'Airtable is not connected yet' }, 501)

  try {
    if (req.method === 'GET') {
      const [calls, emails, ...rest] = await Promise.all([list('Calls', { sort: 'Call Time', max: MAX_CALLS }), list('Emails', { sort: 'Last Message At', max: MAX_EMAILS }), ...TABLES.map((t) => list(t))])
      return json(shape({ Calls: calls, Emails: emails, ...Object.fromEntries(TABLES.map((t, i) => [t, rest[i]])) }))
    }
    if (req.method !== 'POST') return json({ error: 'Use GET or POST' }, 405)
    if (!req.headers.get('content-type')?.startsWith('application/json')) return json({ error: 'Send JSON' }, 415)

    const body = await req.json().catch(() => null)
    if (!body || !Object.hasOwn(actions, body.action)) return json({ error: 'Unknown change' }, 400)
    const problem = await actions[body.action](body)
    return problem ? json({ error: problem }, 400) : json({ ok: true })
  } catch (e) {
    if (!(e instanceof AirtableError)) throw e
    const partly = e.made ? `. ${e.made} were added before it stopped` : ''
    return json({ error: e.message + partly }, 502)
  }
}
