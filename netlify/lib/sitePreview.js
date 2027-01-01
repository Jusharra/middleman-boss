import { createHash } from 'node:crypto'
import { generatedSiteFiles, slugify } from '../../src/lib/siteGenerator.js'

const hash = (algorithm, bytes) => createHash(algorithm).update(bytes).digest('hex')
const mimeExtensions = { png: 'png', jpeg: 'jpg', webp: 'webp' }
const headers = `/*
  X-Robots-Tag: noindex, nofollow
  Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; form-action 'none'; base-uri 'none'
`

export function previewFiles(draft) {
  if (!draft || typeof draft.name !== 'string' || !draft.name.trim() || !slugify(draft.city)
    || !/^[A-Z]{2}$/.test(draft.state) || !slugify(draft.keyword) || !Array.isArray(draft.services)
    || draft.services.length > 40 || (draft.locations?.length ?? 0) > 40) {
    throw new Error('This draft needs a site name, city, state, and primary service.')
  }
  const files = generatedSiteFiles(draft, { includeHeld: true })
  for (const [path, content] of Object.entries(files)) {
    if (!path.endsWith('.html')) continue
    files[path] = content.replace(/src="data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)"/gi, (_, mime, base64) => {
      const bytes = Buffer.from(base64, 'base64')
      const assetPath = `assets/${hash('sha256', bytes).slice(0, 24)}.${mimeExtensions[mime.toLowerCase()]}`
      files[assetPath] = bytes
      return `src="/${assetPath}"`
    })
  }
  delete files['sitemap.xml']
  files['robots.txt'] = 'User-agent: *\nDisallow: /\n'
  files._headers = headers
  return files
}

export function netlifyPreviewClient({ siteId, token, request = fetch }) {
  const site = `/sites/${siteId}`

  async function netlify(path, { method = 'GET', body, contentType = 'application/json' } = {}) {
    const response = await request(`https://api.netlify.com/api/v1${path}`, {
      method,
      headers: { Authorization: `Bearer ${token}`, 'Content-Type': contentType },
      body,
      signal: AbortSignal.timeout(12000),
    })
    if (!response.ok) throw new Error(`Netlify returned ${response.status}. Check the preview connection or try again.`)
    return method === 'PUT' ? null : response.json()
  }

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
      const entries = Object.entries(files).map(([path, value]) => {
        const bytes = Buffer.from(value)
        return { path, bytes, sha: hash('sha1', bytes) }
      })
      const manifest = Object.fromEntries(entries.map(({ path, sha }) => [`/${path}`, sha]))
      const deploy = await netlify(`${site}/deploys`, { method: 'POST', body: JSON.stringify({ files: manifest, draft: true, title: `HQ preview: ${draft.name.trim().slice(0, 100)}` }) })
      const initial = preview(deploy)
      const needed = new Set(deploy.required || [])
      const uploads = new Map(entries.filter(({ sha }) => needed.has(sha)).map((entry) => [entry.sha, entry]))
      for (const sha of needed) if (!uploads.has(sha)) throw new Error('Netlify requested a file outside the generated preview.')
      const pending = [...uploads.values()]
      for (let offset = 0; offset < pending.length; offset += 8) {
        await Promise.all(pending.slice(offset, offset + 8).map(({ path, bytes }) => netlify(`/deploys/${initial.id}/files/${path.split('/').map(encodeURIComponent).join('/')}`, {
          method: 'PUT', contentType: 'application/octet-stream', body: bytes,
        })))
      }
      return initial.state === 'ready' ? initial : { id: initial.id, state: initial.state }
    },
    async status(id) {
      return preview(await netlify(`${site}/deploys/${id}`))
    },
  }
}
