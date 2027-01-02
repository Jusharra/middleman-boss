// Opens one of your live websites in HQ's editor, and publishes the changes you approve to its GitHub repo.
//   GET  /api/site-editor?site=<record id>&path=/  -> the page, its editable text, the site's pages and cities
//   POST /api/site-editor { site, action: 'write' | 'count' | 'publish' | 'undo', ... }
// The repo and web address always come from the website's own record, never from the browser.
import { findMenu } from '../lib/siteMenu.js'
import { readMenu } from '../../src/lib/menus.js'
import { AirtableError, list } from '../lib/airtable.js'
import { readFieldRequest, writeCityFields, writerProblem } from '../lib/cityCopy.js'
import { countWords, findNames, findPhones, readWords } from '../lib/siteDetails.js'
import { publishHosted, readHosted, undoHosted } from '../lib/siteLive.js'
import { findPhoto, mimeOf } from '../lib/siteImages.js'
import { findNap, readNap } from '../lib/siteNap.js'
import { readShell } from '../lib/sitePages.js'
import { findProof } from '../lib/siteProof.js'
import { citiesOf, publish, readLive, readRepo, SiteError, undo } from '../lib/siteRepo.js'
import { pageFile, readPage, readSources } from '../lib/siteSource.js'
import { findColors, isColor } from '../lib/siteStyle.js'
import { readPhoto } from '../lib/siteStore.js'
import { getUser, publishToken } from '../lib/session.js'
import { readProof, proofProblem } from '../../src/lib/proof.js'
import { readPages } from '../../src/lib/livePages.js'
import { webAddress } from '../../src/lib/url.js'

export const config = { path: '/api/site-editor' }
const json = (data, status = 200) => Response.json(data, { status, headers: { 'Cache-Control': 'no-store' } })

async function siteRecord(id) {
  if (!/^rec[A-Za-z0-9]{14}$/.test(id || '')) throw new SiteError('Website not found.')
  const found = (await list('Sites')).find((record) => record.id === id)
  if (!found) throw new SiteError('Website not found.')
  const { fields: f } = found
  const repo = (f['GitHub Repo'] || '').trim().replace(/^https?:\/\/github\.com\//, '').replace(/(?:\.git)?\/?$/, '')
  const url = webAddress(f['Custom Domain'] || f['Netlify URL'])
  // Websites built in HQ have no GitHub repo. HQ keeps their files itself.
  const hosted = !repo && /^[a-f0-9-]{36}$/i.test(f['Netlify Site ID'] || '') && url && await readHosted(f['Netlify Site ID'])
  if (hosted) return { name: f['Site Name'] || 'this website', repo: '', url, hosted: f['Netlify Site ID'], files: hosted.files, images: hosted.images }
  if (!/^[\w-]+\/[\w.-]+$/.test(repo) || /\/\.+$/.test(repo)) throw new SiteError('Add this website\'s GitHub repo in Site details first.')
  if (!url) throw new SiteError('Add this website\'s web address in Site details first.')
  return { name: f['Site Name'] || repo, repo, url }
}

const paths = (text, pattern, base) => [...text.matchAll(pattern)].flatMap(([, link]) => {
  try {
    const url = new URL(link.replace(/&amp;/g, '&').trim(), base)
    return [{ url, path: url.pathname }]
  } catch { return [] }
}).filter(({ path }) => !/\.(?!html?$)[a-z\d]+$/i.test(path))

async function pagesOf(site, html, own) {
  const map = await readLive(site.url, '/sitemap.xml').then((read) => read.text, () => '')
  // A sitemap can name an older domain, so only its paths are used.
  const listed = paths(map, /<loc>([^<]+)<\/loc>/gi, site.url)
  const linked = paths(html, /<a\b[^>]*\bhref=["']([^"'#]+)/gi, site.url).filter(({ url }) => url.origin === new URL(site.url).origin)
  const seen = new Map([['/', '/']])
  const plain = (path) => path.replace(/index\.html$/, '').replace(/\/$/, '') || '/'
  for (const { path } of [...listed, ...linked, ...own]) if (!seen.has(plain(path))) seen.set(plain(path), path.replace(/index\.html$/, ''))
  return [...seen.values()].slice(0, 400)
}

const filesOf = (site) => site.hosted ? { files: site.files, styles: {}, images: site.images } : readRepo(site.repo)

async function open(req, url) {
  const site = await siteRecord(url.searchParams.get('site'))
  const path = url.searchParams.get('path') || '/'
  if (!/^\/(?!\/)[^\\\s]*$/.test(path) || path.length > 300) throw new SiteError('Choose a page on this website.')
  const [repo, live] = await Promise.all([filesOf(site), readLive(site.url, path)])
  const { files, styles, images } = repo
  const file = pageFile(files, path)
  const page = readPage(readSources(files), live.text, path, {
    base: live.url, file,
    photo: (src) => { const found = findPhoto(src, live.url, { files: { ...files, ...styles }, images }); return found && { ...found, mime: found.file ? mimeOf(found.file) : 'image/jpeg' } },
  })
  const cities = citiesOf(files)
  // On a site of plain pages, every page in the repo is a page of the site.
  const own = cities?.mode === 'pages' ? Object.keys(files).filter((name) => /\.html$/.test(name)).map((name) => ({ path: `/${name}` })) : []
  const pages = await pagesOf(site, live.text, own)
  return {
    site: site.name, repo: site.repo, url: site.url, path, file, ...page,
    pages, proof: findProof(files, pages, cities), menu: findMenu(files), cities, phones: findPhones(files, cities), colors: findColors({ ...styles, ...files }), names: findNames(files, live.text), nap: findNap(files, live.text), connected: Boolean(site.hosted || publishToken(req)),
  }
}

const isText = (value, max) => typeof value === 'string' && value.length <= max

function readChanges({ edits = [], city = null, phones = [], words = [], colors = [], photos = [], nap = null, proof = null, made = [], menu = null }) {
  const bad = () => { throw new SiteError('HQ could not read these changes. Reload the editor and try again.') }
  if (!Array.isArray(edits) || edits.length > 200) bad()
  const clean = edits.map((edit) => {
    if (!isText(edit?.was, 20_000) || !isText(edit.value, 20_000) || !Array.isArray(edit.places) || !edit.places.length || edit.places.length > 40) bad()
    const places = edit.places.map(({ file, start }) => isText(file, 300) && !file.split('/').includes('..') && Number.isInteger(start) ? { file, start } : bad())
    return { places, was: edit.was, value: edit.value }
  })
  if (city && (!isText(city.name, 80) || !isText(city.state, 2) || !isText(city.phone, 30) || !isText(city.areas ?? '', 600) || !city.values || typeof city.values !== 'object')) bad()
  const pairs = (list, max) => Array.isArray(list) && list.length <= max && list.every((item) => isText(item?.from, 200) && isText(item.to, 200)) ? list : bad()
  const numbers = pairs(phones, 60).map(({ from, to, city: slug = '' }) => isText(slug, 100) ? { from, to, city: slug } : bad())
  const swaps = pairs(words, 20).map(({ from, to }) => ({ from, to }))
  const paints = pairs(colors, 14).map(({ from, to }) => isColor(from) && isColor(to) ? { from, to } : bad())
  if (!Array.isArray(photos) || photos.length > 20) bad()
  const pictures = photos.map(({ file = '', link = '', ref } = {}) => isText(file, 400) && isText(link, 2000) && Boolean(file) !== Boolean(link) && isText(ref, 100) ? { file, link, ref } : bad())
  let business = null
  if (nap) try { business = readNap(nap) } catch (error) { throw new SiteError(error.message) }
  let fresh = []
  try { fresh = readPages(made) } catch (error) { throw new SiteError(error.message) }
  // New pages are linked from the blocks on the home page, so those are written again too.
  if (fresh.length && !proof) bad()
  let shown = null
  if (proof) {
    try { shown = readProof(proof) } catch (error) { throw new SiteError(error.message) }
    if (proofProblem(shown)) throw new SiteError(proofProblem(shown))
    shown.brand = isText(proof.brand, 120) ? proof.brand.trim() : ''
    shown.site = isText(proof.site, 120) ? proof.site : ''
    shown.logo = /^\/(?!\/)[\w./-]{1,300}$/.test(proof.logo || '') ? proof.logo : ''
    shown.sitePages = Array.isArray(proof.sitePages) ? proof.sitePages.filter((path) => isText(path, 300)).slice(0, 400) : []
  }
  let bar = null
  if (menu) try { bar = readMenu(menu) } catch (error) { throw new SiteError(error.message) }
  if (!bar && !fresh.length && !shown && !business && !clean.length && !city && !numbers.length && !swaps.length && !paints.length && !pictures.length) throw new SiteError('There is nothing to publish yet.')
  return { edits: clean, city, phones: numbers, words: swaps, colors: paints, photos: pictures, nap: business, proof: shown, made: fresh, menu: bar }
}

async function proofPhotos(proof) {
  if (!proof) return null
  const refs = [...new Set(proof.projects.flatMap((item) => [item.before, item.after]).filter((src) => src.startsWith('hq-photo:')))]
  return { ...proof, photos: Object.fromEntries(await Promise.all(refs.map(async (ref) => [ref, await readPhoto(ref)]))) }
}
// The live website's header, footer and styles, for new pages.
async function shellOf(site) {
  const base = new URL(site.url).origin
  const [{ files }, home] = await Promise.all([filesOf(site), readLive(site.url, '/')])
  let count = 0
  const get = async (href, kind) => {
    if (new URL(href).origin !== base || count++ > 25) throw new SiteError('HQ could not read this website’s styles.')
    const res = await fetch(href, { signal: AbortSignal.timeout(10_000) }).catch(() => null)
    if (!res?.ok) throw new SiteError('HQ could not read this website’s styles. Try again in a minute.')
    return kind === 'text' ? res.text() : Buffer.from(await res.arrayBuffer())
  }
  try { return await readShell(home.text, base, files, get) } catch (error) { throw new SiteError(error.message) }
}
const withPhotos = async (changes) => ({ ...changes, proof: await proofPhotos(changes.proof), photos: await Promise.all(changes.photos.map(async ({ ref, ...place }) => ({ ...place, data: await readPhoto(ref) }))) })

async function ready(site, body) {
  const changes = await withPhotos(readChanges(body))
  return changes.made.length ? { ...changes, shell: await shellOf(site) } : changes
}

export default async (req) => {
  if (!getUser(req)) return json({ error: 'Sign in to HQ first.' }, 401)
  const url = new URL(req.url)
  try {
    if (req.method === 'GET') return json(await open(req, url))
    if (req.method !== 'POST') return json({ error: 'Use GET or POST.' }, 405)
    if (req.headers.get('origin') !== url.origin) return json({ error: 'Edit websites from HQ.' }, 403)
    const body = await req.json().catch(() => null)
    if (body?.action === 'write') {
      if (!process.env.ANTHROPIC_API_KEY) return json({ error: 'The AI writer is not connected. Turn on AI features in Netlify or add ANTHROPIC_API_KEY there. You can still type the copy yourself.' }, 503)
      let request
      try { request = readFieldRequest(body) } catch { return json({ error: 'Enter a city and two-letter state first.' }, 400) }
      try { return json(await writeCityFields(request)) } catch (error) {
        console.error('site-editor writer failed', error.status || '', error.message)
        return json({ error: writerProblem(error) }, 502)
      }
    }
    if (body?.action === 'count') {
      let from
      try { ({ from } = readWords({ from: body.from, to: body.to })) } catch (error) { throw new SiteError(error.message) }
      return json({ count: countWords((await filesOf(await siteRecord(body.site))).files, from) })
    }
    if (body?.action === 'shell') return json({ shell: await shellOf(await siteRecord(body.site)) })
    if (!['publish', 'undo'].includes(body?.action)) return json({ error: 'Unknown change.' }, 400)
    const token = publishToken(req)
    // Without GitHub, only a website that HQ keeps itself can be changed.
    const site = await siteRecord(body.site).catch((error) => { if (token) throw error })
    if (site?.hosted) return json(await (body.action === 'undo' ? undoHosted(site.hosted) : publishHosted(site.hosted, await ready(site, body))))
    if (!token) return json({ error: 'Connect GitHub to publish.', reconnect: true }, 403)
    if (body.action === 'undo') return json(await undo(token, site.repo))
    return json(await publish(token, site.repo, await ready(site, body)))
  } catch (error) {
    if (error instanceof SiteError) return json({ error: error.message, ...(error.reconnect && { reconnect: true }) }, 422)
    console.error('site-editor failed', error.message)
    return json({ error: error instanceof AirtableError ? error.message : 'HQ could not open this website. Try again in a minute.' }, 502)
  }
}
