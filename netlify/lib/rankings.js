// Keeps keyword positions in Airtable: the newest on the Keywords row, and one Rank History row per day it was checked.
import { create, list, update } from './airtable.js'
import { seal, unseal } from './secret.js'
import { SerpError, account, findRank } from './serp.js'
import { day } from './shape.js'
import { readSeen, writeSeen } from './siteStore.js'
import { PER_KEYWORD, isDue } from '../../src/lib/rankings.js'

const NAME = 'SerpApi'
const AT_ONCE = 5

const row = async () => (await list('Connections')).find((r) => r.fields.Name === NAME)
export const readKey = async () => unseal((await row())?.fields.Key, NAME)
export async function saveKey(key) {
  const there = await row()
  const Key = key ? seal(key, NAME) : ''
  await (there ? update('Connections', there.id, { Key }) : create('Connections', [{ Name: NAME, Key }]))
}

export function shapeRankings({ keywords, history, sites }) {
  const names = Object.fromEntries(sites.map((s) => [s.id, s.fields['Site Name'] || '']))
  const checks = {}
  for (const { fields: f } of history) {
    if (!f.Date) continue
    for (const id of f.Keyword || []) (checks[id] ||= []).push({ date: f.Date, position: f['Organic Rank'] || null, map: f['Map Pack Rank'] || null })
  }
  return keywords.filter((r) => r.fields.Keyword).map(({ id, fields: f }) => ({
    id, keyword: f.Keyword, siteId: names[f.Site?.[0]] === undefined ? '' : f.Site[0], site: names[f.Site?.[0]] || '', city: f['Search City'] || '',
    position: f['Organic Rank'] || null, map: f['Map Pack Rank'] || null, features: (f['SERP Features'] || '').split(',').map((s) => s.trim()).filter(Boolean),
    page: f['Ranking Page'] || '', checked: f['Last Checked'] || '', problem: f['Check Problem'] || '',
    history: (checks[id] || []).sort((a, b) => a.date.localeCompare(b.date)),
  }))
}

export async function load() {
  const [keywords, history, sites] = await Promise.all([list('Keywords'), list('Rank History'), list('Sites')])
  return { keywords, history, sites }
}

// Searches Google for one keyword and saves what it found. A problem with the keyword itself is saved too, so it is not tried again by itself.
export async function checkKeyword(key, k, { history, sites }, today = day(new Date())) {
  const site = sites.find((s) => s.id === k.siteId)?.fields || {}
  let found
  try {
    found = await findRank(key, { keyword: k.keyword, city: k.city, sites: [site['Custom Domain'], site['Netlify URL']].filter(Boolean) })
  } catch (e) {
    if (e instanceof SerpError && e.kind === 'keyword') await update('Keywords', k.id, { 'Check Problem': e.message })
    throw e
  }
  const ranks = { 'Organic Rank': found.position, 'Map Pack Rank': found.map }
  const same = history.find((r) => r.fields.Date === today && r.fields.Keyword?.includes(k.id))
  await (same ? update('Rank History', same.id, ranks) : create('Rank History', [{ Date: today, Keyword: [k.id], ...ranks }]))
  await update('Keywords', k.id, { ...ranks, 'SERP Features': found.features.join(', '), 'Ranking Page': found.page || null, 'Last Checked': today, 'Check Problem': '' })
  return found.seen
}

// Keeps what page one looked like at the newest check. Losing it never spoils a saved position.
export async function keepSeen(entries, known = []) {
  const fresh = entries.filter(([, seen]) => seen)
  if (!fresh.length) return
  try {
    const all = { ...await readSeen(), ...Object.fromEntries(fresh) }
    await writeSeen(known.length ? Object.fromEntries(Object.entries(all).filter(([id]) => known.includes(id))) : all)
  } catch (error) { console.error('keeping page one failed', error.message) }
}

// The oldest checks go first, so when searches run short every keyword still gets its turn.
export async function checkDue(today = day(new Date())) {
  const key = await readKey()
  if (!key) return 0
  const base = await load()
  const due = shapeRankings(base).filter((k) => isDue(k, today)).sort((a, b) => a.checked.localeCompare(b.checked))
  if (!due.length) return 0
  const { left } = await account(key)
  const now = due.slice(0, Math.min(AT_ONCE, Math.floor(left / PER_KEYWORD)))
  const done = await Promise.allSettled(now.map((k) => checkKeyword(key, k, base, today)))
  for (const d of done) if (d.status === 'rejected' && !(d.reason instanceof SerpError)) throw d.reason
  await keepSeen(done.flatMap((d, i) => d.status === 'fulfilled' ? [[now[i].id, d.value]] : []), base.keywords.map((k) => k.id))
  return done.filter((d) => d.status === 'fulfilled').length
}
