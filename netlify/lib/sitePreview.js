import { createHash } from 'node:crypto'
import { generatedSiteFiles, slugify } from '../../src/lib/siteGenerator.js'

const hash = (algorithm, bytes) => createHash(algorithm).update(bytes).digest('hex')
const mimeExtensions = { png: 'png', jpeg: 'jpg', webp: 'webp' }
const headers = `/*
  X-Robots-Tag: noindex, nofollow
  Content-Security-Policy: default-src 'none'; script-src-attr 'unsafe-inline'; style-src 'unsafe-inline'; img-src 'self' data:; form-action 'none'; base-uri 'none'
`

// Moves photos out of the pages into their own files, once each.
export function packImages(pages) {
  const files = { ...pages }
  for (const [path, content] of Object.entries(pages)) {
    if (!path.endsWith('.html')) continue
    files[path] = content.replace(/src="data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)"/gi, (_, mime, base64) => {
      const bytes = Buffer.from(base64, 'base64')
      const assetPath = `assets/${hash('sha256', bytes).slice(0, 24)}.${mimeExtensions[mime.toLowerCase()]}`
      files[assetPath] = bytes
      return `src="/${assetPath}"`
    })
  }
  return files
}

export function previewFiles(draft) {
  if (!draft || typeof draft.name !== 'string' || !draft.name.trim() || !slugify(draft.city)
    || !/^[A-Z]{2}$/.test(draft.state) || !slugify(draft.keyword) || !Array.isArray(draft.services)
    || draft.services.length > 40 || (draft.locations?.length ?? 0) > 60) {
    throw new Error('This draft needs a site name, city, state, and primary service.')
  }
  const files = packImages(generatedSiteFiles(draft, { includeHeld: true }))
  delete files['sitemap.xml']
  files['robots.txt'] = 'User-agent: *\nDisallow: /\n'
  files._headers = headers
  return files
}

export function netlifyApi({ token, request = fetch }) {
  return async function netlify(path, { method = 'GET', body, contentType = 'application/json' } = {}) {
    const response = await request(`https://api.netlify.com/api/v1${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': contentType },
      body,
      signal: AbortSignal.timeout(12000),
    })
    if (!response.ok) throw Object.assign(new Error(`Netlify returned ${response.status}. Check the Netlify connection or try again.`), { status: response.status })
    return method === 'PUT' || method === 'DELETE' ? null : response.json()
  }
}

// Starts a deploy from a list of files and uploads the ones Netlify does not have yet.
export async function deployFiles(netlify, siteId, files, options, check = (deploy) => deploy) {
  const entries = Object.entries(files).map(([path, value]) => {
    const bytes = Buffer.from(value)
    return { path, bytes, sha: hash('sha1', bytes) }
  })
  const manifest = Object.fromEntries(entries.map(({ path, sha }) => [`/${path}`, sha]))
  const deploy = await netlify(`/sites/${siteId}/deploys`, { method: 'POST', body: JSON.stringify({ files: manifest, ...options }) })
  const first = check(deploy)
  const needed = new Set(deploy.required || [])
  const uploads = new Map(entries.filter(({ sha }) => needed.has(sha)).map((entry) => [entry.sha, entry]))
  for (const sha of needed) if (!uploads.has(sha)) throw new Error('Netlify requested a file outside this website.')
  const pending = [...uploads.values()]
  for (let offset = 0; offset < pending.length; offset += 8) {
    await Promise.all(pending.slice(offset, offset + 8).map(({ path, bytes }) => netlify(`/deploys/${deploy.id}/files/${path.split('/').map(encodeURIComponent).join('/')}`, {
      method: 'PUT', contentType: 'application/octet-stream', body: bytes,
    })))
  }
  return first
}

export function netlifyPreviewClient({ siteId, token, request = fetch }) {
  const site = `/sites/${siteId}`

  const netlify = netlifyApi({ token, request })

  function preview(deploy) {
    if (!/^[a-f0-9]{24}$/i.test(deploy.id || '') || deploy.site_id !== siteId || deploy.published_at || deploy.context === 'production') {
      throw new Error('Netlify did not return an unpublished deploy for the preview project.')
    }
    const state = deploy.state === 'ready' ? 'ready' : ['error', 'rejected', 'canceled'].includes(deploy.state) ? 'failed' : 'building'
    const url = deploy.deploy_ssl_url
    if (state === 'ready' && !/^https:\/\/[a-z0-9-]+--[a-z0-9-]+\.netlify\.app\/?$/i.test(url || '')) {
      throw new Error('Netlify did not return an isolated HTTPS preview URL.')
    }
    return { id: deploy.id, state, ...(state === 'ready' && { previewUrl: url }) }
  }

  return {
    async create(draft, files = previewFiles(draft)) {
      const initial = await deployFiles(netlify, siteId, files, { draft: true, title: `HQ preview: ${draft.name.trim().slice(0, 100)}` }, preview)
      return initial.state === 'ready' ? initial : { id: initial.id, state: initial.state }
    },
    async status(id) {
      return preview(await netlify(`${site}/deploys/${id}`))
    },
  }
}
