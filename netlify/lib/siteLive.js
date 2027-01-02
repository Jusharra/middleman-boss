// Puts websites online at Netlify as plain HTML, without GitHub, and keeps a copy of their files so Quick Edit can change them.
import { create, list, update } from './airtable.js'
import { seal, unseal } from './secret.js'
import { deployFiles, netlifyApi, packImages } from './sitePreview.js'
import { isPhoto } from './siteImages.js'
import { buildChanges, SiteError } from './siteRepo.js'
import { allowForms, connectForms, isEmail, matchedEmail } from './siteForms.js'
import { draftRow, readForms, readLiveFiles, setRow, writeLiveFiles } from './siteStore.js'
import { generatedSiteFiles, slugify } from '../../src/lib/siteGenerator.js'
import { launchCheck } from '../../src/lib/cityPages.js'
import { webAddress } from '../../src/lib/url.js'

const NAME = 'Netlify'
const connection = async () => (await list('Connections')).find((row) => row.fields.Name === NAME)
export const readToken = async () => unseal((await connection())?.fields.Key, NAME) || process.env.HQ_PREVIEW_NETLIFY_TOKEN || ''

export async function saveToken(token) {
  await netlifyApi({ token })('/sites?per_page=1').catch((error) => {
    throw new SiteError([401, 403].includes(error.status) ? 'Netlify did not accept that token. Make a new one and paste it again.' : 'HQ could not reach Netlify. Try again in a minute.')
  })
  const there = await connection()
  const Key = seal(token, NAME)
  await (there ? update('Connections', there.id, { Key }) : create('Connections', [{ Name: NAME, Key }]))
}

export async function client() {
  const token = await readToken()
  if (!token) throw new SiteError('Connect Netlify first.')
  return netlifyApi({ token })
}

const problem = (error) => {
  if (error instanceof SiteError) return error
  console.error('netlify publish failed', error.status || '', error.message)
  return new SiteError([401, 403].includes(error.status) ? 'Netlify refused HQ\'s token. Connect Netlify again.' : error.status === 429 ? 'Netlify allows 3 publishes a minute. Wait a minute and try again.' : 'Netlify had a problem, so nothing new went live. Try again in a minute.')
}

const packed = (files) => Object.fromEntries(Object.entries(files).map(([path, value]) => [path, typeof value === 'string' ? value : { base64: Buffer.from(value).toString('base64') }]))
const unpacked = (files) => Object.fromEntries(Object.entries(files).map(([path, value]) => [path, typeof value === 'string' ? value : Buffer.from(value.base64, 'base64')]))
const textFiles = (files) => Object.fromEntries(Object.entries(files).filter(([, value]) => typeof value === 'string'))
const photoFiles = (files) => Object.keys(files).filter((file) => typeof files[file] !== 'string' && isPhoto(file))

// The copy is saved only after Netlify has every file, so it always matches what is online.
async function goLive(netlify, netlifyId, files, by, title, canUndo = true) {
  const before = await readLiveFiles(netlifyId)
  const deploy = await deployFiles(netlify, netlifyId, unpacked(files), { title }).catch((error) => { throw problem(error) })
  if (before) await writeLiveFiles(netlifyId, before, 'previous')
  await writeLiveFiles(netlifyId, { files, by, deploy: deploy.id, canUndo: canUndo && Boolean(before) })
  return deploy.id
}

async function newProject(netlify, draft) {
  const name = slugify(draft.name).slice(0, 50).replace(/-$/, '')
  const city = slugify(`${draft.city}-${draft.state}`)
  for (const option of [name, `${name}-${city}`.slice(0, 60), `${name.slice(0, 50)}-${Math.random().toString(36).slice(2, 7)}`]) {
    try { return await netlify('/sites', { method: 'POST', body: JSON.stringify({ name: option.replace(/-$/, '') }) }) }
    catch (error) { if (error.status !== 422) throw problem(error) }
  }
  throw new SiteError('Netlify did not accept a web address for this name. Change the brand name and try again.')
}

export async function publishDraft(draft, { origin, replace = false }) {
  const { stops, pages } = launchCheck(draft)
  if (stops.length) throw new SiteError(`Before this goes live: ${stops.map((item) => item.text).join('. ')}.`)
  const row = await draftRow(draft.id)
  if (!row) throw new SiteError('Save this draft first.')
  const netlify = await client()
  let netlifyId = row.fields['Netlify Site ID']
  let url = webAddress(row.fields.Website)
  if (netlifyId) {
    if (!replace && (await readLiveFiles(netlifyId))?.by === 'quick-edit') {
      throw Object.assign(new SiteError('You changed this site in Quick Edit after it went live. Publishing this draft would replace those changes.'), { edited: true })
    }
  } else {
    const made = await newProject(netlify, draft)
    netlifyId = made.id
    url = webAddress(made.ssl_url || `https://${made.name}.netlify.app`).replace(/^http:/, 'https:')
    // Saved right away, so a failed upload continues with this project and never makes a second one.
    await setRow(row, { 'Netlify Site ID': netlifyId, Website: url })
  }
  const sites = await list('Sites')
  const site = sites.find((item) => item.id === row.fields.Site?.[0] || item.fields['Netlify Site ID'] === netlifyId)
  const base = webAddress(site?.fields['Custom Domain']) || webAddress(site?.fields['Netlify URL']) || url
  const files = packImages(generatedSiteFiles({ ...draft, domain: base }, { pages, forms: true }))
  await allowForms(netlify, netlifyId).catch((error) => { throw problem(error) })
  const deploy = await goLive(netlify, netlifyId, packed(files), 'builder', `HQ: ${draft.name.trim().slice(0, 100)}`)

  const siteId = site?.id || (await create('Sites', [{ 'Site Name': draft.name.trim().slice(0, 200), 'Netlify URL': url, 'Netlify Site ID': netlifyId, Status: 'Live' }]))[0]
  await setRow(row, { Status: 'Live', Pages: pages.length, Website: base, Site: [siteId] })
  if (/^rec[A-Za-z0-9]{14}$/.test(draft.nicheId || '')) {
    const niche = (await list('Niches')).find((item) => item.id === draft.nicheId)
    if (niche && !niche.fields.Site?.length) await update('Niches', niche.id, { Site: [siteId] })
  }
  // The site is online by now, so a problem here is reported and can be fixed by publishing again.
  const own = draft.requestEmail?.trim()
  const requests = await (async () => connectForms(netlify, netlifyId, { origin, email: isEmail(own) ? own : (await readForms(netlifyId))?.email || await matchedEmail({ name: draft.name, nicheIds: [draft.nicheId] }) }))().catch((error) => {
    console.error('form setup failed', error.status || '', error.message)
    return { email: '', warning: 'The site is going online, but HQ could not set up where its requests go. Publish again in a minute.' }
  })
  return { url: base, siteId, deploy, pages: pages.length, requests }
}

export async function deployState(id) {
  const netlify = await client()
  const deploy = await netlify(`/deploys/${id}`).catch((error) => { throw problem(error) })
  return deploy.state === 'ready' ? 'ready' : ['error', 'rejected', 'canceled'].includes(deploy.state) ? 'failed' : 'building'
}

// Quick Edit for a website that lives only at Netlify.
export async function readHosted(netlifyId) {
  const now = await readLiveFiles(netlifyId)
  return now && { files: textFiles(now.files), images: photoFiles(now.files) }
}

export async function publishHosted(netlifyId, changes) {
  const now = await readLiveFiles(netlifyId)
  let changed
  try { changed = buildChanges(textFiles(now.files), changes, { images: photoFiles(now.files) }) } catch (error) { throw new SiteError(error.message) }
  if (!Object.keys(changed).length) throw new SiteError('These changes are already on the site.')
  return { deploy: await goLive(await client(), netlifyId, { ...now.files, ...changed }, 'quick-edit', 'HQ: Quick Edit') }
}

export async function undoHosted(netlifyId) {
  const [now, before] = await Promise.all([readLiveFiles(netlifyId), readLiveFiles(netlifyId, 'previous')])
  if (!now?.canUndo || !before) throw new SiteError('There is nothing to undo on this site.')
  return { deploy: await goLive(await client(), netlifyId, before.files, before.by, 'HQ: Undo', false) }
}
