// Reads a website's files from its GitHub repo, and publishes changes to it as one commit.
import { applyMenu } from './siteMenu.js'
import { gunzipSync } from 'node:zlib'
import { addCity, findCities } from './siteCities.js'
import { addCityPages, findPageCities } from './siteCityPages.js'
import { replacePhone, replaceWords } from './siteDetails.js'
import { isPhoto, replacePhotos } from './siteImages.js'
import { applyNap } from './siteNap.js'
import { addPages } from './sitePages.js'
import { applyProof } from './siteProof.js'
import { applyEdits, isSource } from './siteSource.js'
import { replaceColors } from './siteStyle.js'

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
  const styles = {}
  const images = []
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
    if (type !== '5' && isPhoto(name)) images.push(name)
    if (type !== '5' && size <= 400_000 && /\.(?:css|scss)$/i.test(name) && !/(?:^|\/)(?:node_modules|dist|build|\.[^/]+)\//.test(name)) styles[name] = body.toString('utf8')
    // The list of pages for Google is text that new pages are added to.
    if (type !== '5' && size <= 400_000 && /^(?:public\/)?sitemap\.xml$/.test(name)) styles[name] = body.toString('utf8')
    // A page HQ added carries its styles, so it can be larger than other source files.
    if (type !== '5' && (isSource(name, size) || (size <= 2_000_000 && /index\.html$/.test(name) && isSource(name, 0) && body.includes('<meta name="hq-page"')))) files[name] = body.toString('utf8')
  }
  // These sites rewrite data/ from Airtable on every build, so an edit there would be lost.
  if (generated) for (const name of Object.keys(files)) if (name.startsWith('data/')) delete files[name]
  return { files, styles, images, commit }
}

export const citiesOf = (files) => findCities(files) || findPageCities(files)

// Works out every file that the approved changes touch, without saving anything.
export function buildChanges(files, { edits = [], city = null, phones = [], words = [], colors = [], photos = [], nap = null, proof = null, made = [], shell = null, menu = null }, { styles = {}, images = [] } = {}) {
  const now = { ...files }
  const put = (part) => Object.assign(now, part)
  if (edits.length) put(applyEdits(files, edits))
  if (city) {
    const list = findCities(files)
    put(list ? { [list.file]: addCity(now[list.file], list.file, city) } : addCityPages(files, city, now['index.html']))
  }
  for (const phone of phones) put(replacePhone(now, phone, citiesOf(now)))
  for (const change of words) put(replaceWords(now, change))
  if (nap) put(applyNap(now, nap))
  if (colors.length) put(replaceColors({ ...styles, ...now }, colors))
  if (photos.length) put(replacePhotos(now, images, photos))
  if (made.length) put(addPages({ ...styles, ...now }, images, made, shell))
  // Last, because it can add photo files, and the steps above only read text.
  if (proof) put(applyProof(now, images, proof, [...proof.sitePages, ...made.map((page) => page.path)]))
  put(applyMenu(now, images, menu))
  return Object.fromEntries(Object.entries(now).filter(([file, text]) => text !== (files[file] ?? styles[file])))
}

const cache = new Map()
export async function readRepo(repo, { ref = 'HEAD' } = {}) {
  const saved = cache.get(repo)
  if (ref !== 'HEAD' ? saved?.commit === ref : saved && Date.now() - saved.at < 60_000) return saved
  const res = await fetch(`https://codeload.github.com/${repo}/tar.gz/${ref}`, { headers: AGENT, signal: AbortSignal.timeout(20_000) })
  if (res.status === 404) throw new SiteError(`HQ cannot read ${repo}. Check the repo name in Site details, and that the repo is public.`)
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
    .catch(() => { throw new SiteError('The live site did not answer. Check its web address in Site details.') })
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

export async function publish(token, repo, changes) {
  const { edits = [], city = null, phones = [], words = [], colors = [], photos = [], nap = null, proof = null, made = [] } = changes
  const call = api(token, repo)
  const { branch, head } = await branchOf(call)
  const { files, ...rest } = await readRepo(repo, { ref: head })
  let changed
  try { changed = buildChanges(files, changes, rest) } catch (error) { throw new SiteError(error.message) }
  if (!Object.keys(changed).length) throw new SiteError('These changes are already on the site.')
  const base = await call(`/git/commits/${head}`)
  const entries = []
  for (const [path, content] of Object.entries(changed)) {
    // Photos go up by themselves first, because a tree can only hold text.
    const part = typeof content === 'string' ? { content } : { sha: (await call('/git/blobs', { content: content.base64, encoding: 'base64' })).sha }
    entries.push({ path, mode: '100644', type: 'blob', ...part })
  }
  const tree = await call('/git/trees', { base_tree: base.tree.sha, tree: entries })
  const count = edits.length + phones.length + words.length + colors.length + photos.length + (nap ? 1 : 0) + (proof && !made.length ? 1 : 0)
  const what = [city && `Add ${city.name}`, made.length && `${city ? 'add' : 'Add'} ${made.length} new ${made.length === 1 ? 'page' : 'pages'}`, count && `${city || made.length ? 'make' : 'Make'} ${count} ${count === 1 ? 'edit' : 'edits'}`].filter(Boolean).join(', ')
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
