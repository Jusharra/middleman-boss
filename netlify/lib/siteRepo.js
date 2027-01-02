// Reads a website's files from its GitHub repo, and publishes changes to it as one commit.
import { gunzipSync } from 'node:zlib'
import { addCity } from './siteCities.js'
import { applyEdits, isSource } from './siteSource.js'

const MARK = 'Saved from HQ'
const UNDO = 'Undone from HQ'
const AGENT = { 'User-Agent': 'hq-admin' }
export class SiteError extends Error {}

const clean = (buffer) => buffer.toString('utf8').replace(/\0[\s\S]*$/, '')
const pax = (buffer, key) => new RegExp(`(?:^|\\n)\\d+ ${key}=([^\\n]*)`).exec(buffer.toString('utf8'))?.[1]

// A .tar.gz from GitHub: 512-byte headers, each followed by its file. The commit is in the first header.
export function unpack(archive) {
  const tar = gunzipSync(archive, { maxOutputLength: 250_000_000 })
  const files = {}
  let commit = ''
  let longName = ''
  let generated = false
  for (let at = 0; at + 512 <= tar.length;) {
    const head = tar.subarray(at, at + 512)
    if (!head[0]) break
    const size = parseInt(clean(head.subarray(124, 136)), 8) || 0
    const type = String.fromCharCode(head[156])
    const body = tar.subarray(at + 512, at + 512 + size)
    at += 512 + Math.ceil(size / 512) * 512
    if (type === 'g') { commit = pax(body, 'comment') || ''; continue }
    if (type === 'x') { longName = pax(body, 'path') || ''; continue }
    const prefix = clean(head.subarray(345, 500))
    const name = (longName || (prefix ? `${prefix}/` : '') + clean(head.subarray(0, 100))).replace(/^[^/]+\//, '')
    longName = ''
    if (/(?:^|\/)sync-airtable\.[a-z]+$/.test(name)) generated = true
    if (type !== '5' && isSource(name, size)) files[name] = body.toString('utf8')
  }
  // These sites rewrite data/ from Airtable on every build, so an edit there would be lost.
  if (generated) for (const name of Object.keys(files)) if (name.startsWith('data/')) delete files[name]
  return { files, commit }
}

const cache = new Map()
export async function readRepo(repo, { fresh = false } = {}) {
  const saved = cache.get(repo)
  if (!fresh && saved && Date.now() - saved.at < 60_000) return saved
  const res = await fetch(`https://codeload.github.com/${repo}/tar.gz/HEAD`, { headers: AGENT, signal: AbortSignal.timeout(20_000) })
  if (res.status === 404) throw new SiteError(`HQ cannot read ${repo}. Check the repo name with Quick Edit, and that the repo is public.`)
  if (!res.ok) throw new SiteError('GitHub did not answer. Try again in a minute.')
  const read = { ...unpack(Buffer.from(await res.arrayBuffer())), at: Date.now() }
  cache.clear()
  cache.set(repo, read)
  return read
}

// Gets one page of the live site. The address comes from the website's record, never from the browser.
export async function readLive(base, path) {
  const url = new URL(path, base)
  if (url.origin !== new URL(base).origin) throw new SiteError('Choose a page on this website.')
  const res = await fetch(url, { headers: { ...AGENT, Accept: 'text/html,application/xml' }, signal: AbortSignal.timeout(12_000) })
    .catch(() => { throw new SiteError('The live site did not answer. Check its web address with Quick Edit.') })
  const host = (value) => new URL(value).hostname.replace(/^www\./, '')
  if (!res.ok || (res.url && host(res.url) !== host(base))) throw new SiteError(`The live site has no page at ${url.pathname}.`)
  const text = await res.text()
  if (text.length > 3_000_000) throw new SiteError('This page is too large to edit here.')
  return { text, url: res.url || url.href }
}

function api(token, repo) {
  return async (path, body, method = body ? 'POST' : 'GET') => {
    const res = await fetch(`https://api.github.com/repos/${repo}${path}`, {
      method, signal: AbortSignal.timeout(20_000),
      headers: { ...AGENT, Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', ...(body && { 'Content-Type': 'application/json' }) },
      ...(body && { body: JSON.stringify(body) }),
    })
    if (res.status === 401) throw Object.assign(new SiteError('Connect GitHub again to publish.'), { reconnect: true })
    if (res.status === 403 || res.status === 404) throw new SiteError(`GitHub did not let HQ change ${repo}. The GitHub account you connected needs write access to it.`)
    if (res.status === 409 || res.status === 422) throw new SiteError('This site changed while you were publishing. Reload the editor and try again.')
    if (!res.ok) throw new SiteError('GitHub had a problem. Nothing was published. Try again in a minute.')
    return res.json()
  }
}

async function branchOf(call) {
  const { default_branch: branch, permissions } = await call('')
  if (!permissions?.push) throw new SiteError('The GitHub account you connected cannot change this site. Connect the account that owns it.')
  return { branch, head: (await call(`/git/ref/heads/${branch}`)).object.sha }
}

export async function publish(token, repo, { edits = [], city = null, cityFile = '' }) {
  const call = api(token, repo)
  const { branch, head } = await branchOf(call)
  const names = new Set(edits.flatMap((edit) => edit.places.map((place) => place.file)))
  if (city) names.add(cityFile)
  const files = {}
  for (const name of names) {
    const found = await call(`/contents/${name.split('/').map(encodeURIComponent).join('/')}?ref=${head}`)
    files[name] = Buffer.from(found.content, 'base64').toString('utf8')
  }
  let changed
  try {
    changed = edits.length ? applyEdits(files, edits) : {}
    if (city) changed[cityFile] = addCity(changed[cityFile] ?? files[cityFile], cityFile, city)
  } catch (error) { throw new SiteError(error.message) }
  const base = await call(`/git/commits/${head}`)
  const tree = await call('/git/trees', { base_tree: base.tree.sha, tree: Object.entries(changed).map(([path, content]) => ({ path, mode: '100644', type: 'blob', content })) })
  const what = [city && `Add ${city.name}`, edits.length && `${city ? 'edit' : 'Edit'} ${edits.length} ${edits.length === 1 ? 'text' : 'texts'}`].filter(Boolean).join(', ')
  const commit = await call('/git/commits', { message: `${what}\n\n${MARK}`, tree: tree.sha, parents: [head] })
  // Not forced: if anything else landed in the meantime, GitHub refuses and nothing is overwritten.
  await call(`/git/refs/heads/${branch}`, { sha: commit.sha, force: false }, 'PATCH')
  cache.delete(repo)
  return { commit: commit.sha }
}

export async function undo(token, repo) {
  const call = api(token, repo)
  const { branch, head } = await branchOf(call)
  const last = await call(`/git/commits/${head}`)
  if (!last.message.endsWith(MARK) || last.parents.length !== 1) throw new SiteError('The latest change to this site was not made in HQ, so there is nothing to undo here.')
  const before = await call(`/git/commits/${last.parents[0].sha}`)
  const commit = await call('/git/commits', { message: `Undo: ${last.message.split('\n')[0]}\n\n${UNDO}`, tree: before.tree.sha, parents: [head] })
  await call(`/git/refs/heads/${branch}`, { sha: commit.sha, force: false }, 'PATCH')
  cache.delete(repo)
  return { commit: commit.sha }
}
