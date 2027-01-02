// Website drafts and the files of websites HQ published. They are kept in Netlify's own file storage, so photos never fill up Airtable.
// Airtable only holds the list: one row per draft, with its name, place and status.
import { createHash } from 'node:crypto'
import { getStore } from '@netlify/blobs'
import { create, list, remove, update } from './airtable.js'

const TABLE = 'Website Drafts'
const PHOTO = /^data:image\/(?:png|jpeg|webp);base64,[A-Za-z0-9+/=]+$/
const REF = /^hq-photo:([a-f0-9]{64})$/
export const isDraftId = (id) => typeof id === 'string' && /^[\w-]{1,120}$/.test(id)
export class StoreError extends Error {}

let open = (name) => getStore({ name, consistency: 'strong' })
export const useStore = (fake) => { open = fake }
const drafts = () => open('website-drafts')
const photos = () => open('website-photos')
const live = () => open('live-websites')

export const shapeDraft = ({ fields: f }) => ({
  id: f['Draft ID'], name: f['Site Name'] || '', place: f.City || '', niche: f.Niche || '', status: f.Status || 'Draft',
  pages: f.Pages || 0, url: f.Website || '', saved: f['Saved At'] || '', siteId: f.Site?.[0] || '',
})
export const draftRows = async () => (await list(TABLE)).filter((row) => isDraftId(row.fields['Draft ID']))
export const draftRow = async (id) => (await draftRows()).find((row) => row.fields['Draft ID'] === id)
export const setRow = (row, fields) => update(TABLE, row.id, fields, true)

// Every text in the draft, photos included, is a string, so photo references can be swapped in one walk.
function walk(value, change) {
  if (typeof value === 'string') return change(value)
  if (Array.isArray(value)) return value.map((item) => walk(item, change))
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, walk(item, change)]))
  return value
}

export async function savePhoto(data) {
  if (typeof data !== 'string' || data.length > 1_500_000 || !PHOTO.test(data)) throw new StoreError('Choose a PNG, JPEG or WebP photo.')
  const key = createHash('sha256').update(data).digest('hex')
  await photos().set(key, data)
  return `hq-photo:${key}`
}
export const readPhoto = (ref) => REF.test(ref) ? photos().get(REF.exec(ref)[1]) : null

// `version` is the copy the browser started from. An older one is refused, so two computers can't overwrite each other.
export async function saveDraft(draft, version) {
  const text = JSON.stringify(draft)
  if (!isDraftId(draft?.id) || typeof draft.name !== 'string' || !draft.name.trim() || !Array.isArray(draft.services)) throw new StoreError('This draft is not complete.')
  if (text.includes('"data:image/')) throw new StoreError('Save the photos first.')
  const saved = await drafts().set(draft.id, text, version ? { onlyIfMatch: version } : { onlyIfNew: true })
  if (!saved.modified) throw Object.assign(new StoreError('This draft was changed on another computer or tab.'), { conflict: true })
  return saved.etag
}

export async function listDraft(draft, fields) {
  const there = await draftRow(draft.id)
  const row = {
    'Site Name': draft.name.trim().slice(0, 90), City: `${draft.city}, ${draft.state}`.slice(0, 100), Niche: String(draft.keyword || '').slice(0, 120),
    'Saved At': new Date().toISOString(), ...fields,
  }
  if (there) await setRow(there, row)
  else await create(TABLE, [{ 'Draft ID': draft.id, Status: 'Draft', ...row }], true)
}

export async function readDraft(id) {
  const found = await drafts().getWithMetadata(id)
  return found && { draft: JSON.parse(found.data), version: found.etag }
}

export async function withPhotos(draft) {
  const refs = new Set()
  walk(draft, (text) => { if (REF.test(text)) refs.add(text); return text })
  const found = new Map(await Promise.all([...refs].map(async (ref) => [ref, await readPhoto(ref) || ''])))
  return walk(draft, (text) => found.get(text) ?? text)
}

export async function deleteDraft(id) {
  const row = await draftRow(id)
  if (row?.fields['Netlify Site ID']) throw new StoreError('This draft is a live website now, so HQ keeps it.')
  await drafts().delete(id)
  if (row) await remove(TABLE, row.id)
}

// The files of a live website: pages as text, photos as base64. `previous` is what Undo goes back to.
export const readLiveFiles = (netlifyId, which = 'now') => live().get(`${netlifyId}/${which}`, { type: 'json' })
export const writeLiveFiles = (netlifyId, value, which = 'now') => live().setJSON(`${netlifyId}/${which}`, value)

// How a website's form requests are passed on, and which requests already became a lead.
const requests = () => open('website-requests')
export const readForms = (netlifyId) => live().get(`${netlifyId}/forms`, { type: 'json' })
export const writeForms = (netlifyId, value) => live().setJSON(`${netlifyId}/forms`, value)
export const claimRequest = async (id) => (await requests().set(id, new Date().toISOString(), { onlyIfNew: true })).modified
export const releaseRequest = (id) => requests().delete(id)

// What Google showed: per niche for Campaigns, and per keyword for Rankings. Airtable only keeps the positions.
const google = () => open('google-research')
// Which niches are being researched, and which results have not been looked at yet.
export const readJobs = async () => await google().get('research-jobs', { type: 'json' }) || {}
export const writeJobs = (value) => google().setJSON('research-jobs', value)
export const readResearch = (nicheId) => google().get(`niche/${nicheId}`, { type: 'json' })
export const writeResearch = (nicheId, value) => google().setJSON(`niche/${nicheId}`, value)
export const readSeen = async () => await google().get('keywords', { type: 'json' }) || {}
export const writeSeen = (value) => google().setJSON('keywords', value)

// What HQ read on each live website, and per keyword: what page one writes about and where the owner has posted.
export const readSitePages = async (siteId) => google().get(`site/${siteId}`, { type: 'json' })
export const writeSitePages = async (siteId, value) => google().setJSON(`site/${siteId}`, value)
export const readNotes = async (keywordId) => google().get(`plan/${keywordId}`, { type: 'json' })
export const writeNotes = async (keywordId, value) => google().setJSON(`plan/${keywordId}`, value)
export const dropNotes = async (keywordId) => google().delete(`plan/${keywordId}`)
