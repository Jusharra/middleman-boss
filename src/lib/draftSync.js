// Keeps website drafts in HQ. The browser still holds its own copy, so nothing is lost if the connection drops.

// Which saved copy each open draft came from. This belongs to the draft in this tab, never to other tabs,
// so a tab with old text cannot pass for a newer one. The browser's copy carries it along as `hq`.
const tabs = new Map()
export const known = (id) => tabs.get(id) || { version: '', dirty: false }
export const remember = (id, change) => tabs.set(id, { ...known(id), ...change })
export const pack = (draft) => ({ ...draft, hq: known(draft.id) })
export function unpack({ hq, ...draft }) {
  tabs.set(draft.id, hq || { version: '', dirty: false })
  return draft
}

export async function hqRequest(path, body) {
  const response = await fetch(path, body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) throw Object.assign(new Error(data?.error || 'HQ could not be reached. Try again.'), { status: response.status, ...data })
  return data
}

function strings(value, visit) {
  if (typeof value === 'string') return visit(value)
  if (Array.isArray(value)) return value.map((item) => strings(item, visit))
  if (value && typeof value === 'object') return Object.fromEntries(Object.entries(value).map(([key, item]) => [key, strings(item, visit)]))
  return value
}

// Photos go up once each. The draft then only carries a reference to them.
const uploaded = new Map()
async function withoutPhotos(draft) {
  const photos = new Set()
  strings(draft, (text) => { if (text.startsWith('data:image/') && !uploaded.has(text)) photos.add(text); return text })
  for (const data of photos) uploaded.set(data, (await hqRequest('/api/site-drafts', { action: 'photo', data })).ref)
  return strings(draft, (text) => uploaded.get(text) || text)
}

const listed = new Map()
export async function saveToHq(draft) {
  const light = await withoutPhotos(draft)
  const summary = [draft.name, draft.city, draft.state, draft.keyword].join('|')
  const { version } = await hqRequest('/api/site-drafts', { action: 'save', draft: light, version: known(draft.id).version, list: listed.get(draft.id) !== summary })
  listed.set(draft.id, summary)
  remember(draft.id, { version })
  return version
}

export async function openFromHq(id) {
  const { draft, version } = await hqRequest(`/api/site-drafts?id=${encodeURIComponent(id)}`)
  const refs = new Set()
  strings(draft, (text) => { if (text.startsWith('hq-photo:')) refs.add(text); return text })
  const photos = new Map(await Promise.all([...refs].map(async (ref) => {
    const data = await hqRequest(`/api/site-drafts?photo=${encodeURIComponent(ref)}`).then((found) => found.data, (failure) => {
      // Only a photo that is really gone may be dropped. Otherwise the next save would remove it for good.
      if (failure.status === 404) return ''
      throw failure
    })
    if (data) uploaded.set(data, ref)
    return [ref, data]
  })))
  return { draft: strings(draft, (text) => photos.get(text) ?? text), version }
}
