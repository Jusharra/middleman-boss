import { createHash } from 'node:crypto'
import { generatedSiteFiles, slugify } from '../../src/lib/siteGenerator.js'

const digest = (value) => createHash('sha256').update(value).digest('hex')
const mimeExtensions = { png: 'png', jpeg: 'jpg', webp: 'webp' }

export function previewFiles(draft) {
  if (!draft || typeof draft.name !== 'string' || !draft.name.trim() || !slugify(draft.city)
    || !/^[A-Z]{2}$/.test(draft.state) || !slugify(draft.keyword) || !Array.isArray(draft.services)
    || draft.services.length > 40 || (draft.locations?.length ?? 0) > 40) {
    throw new Error('This draft needs a site name, city, state, and primary service.')
  }
  const files = generatedSiteFiles(draft)
  const assets = new Map()
  for (const [path, content] of Object.entries(files)) {
    if (!path.endsWith('.html')) continue
    files[path] = content.replace(/src="data:image\/(png|jpeg|webp);base64,([A-Za-z0-9+/=]+)"/g, (match, mime, base64) => {
      const assetPath = `assets/${digest(base64).slice(0, 24)}.${mimeExtensions[mime]}`
      assets.set(assetPath, base64)
      return `src="/${assetPath}"`
    })
  }
  const tree = Object.entries(files).map(([path, content]) => ({ path: `site/${path}`, mode: '100644', type: 'blob', content }))
  tree.push({ path: 'site/_headers', mode: '100644', type: 'blob', content: "/*\n  X-Robots-Tag: noindex, nofollow\n  Content-Security-Policy: default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; form-action 'none'; base-uri 'none'\n" })
  tree.push({ path: 'netlify.toml', mode: '100644', type: 'blob', content: '[build]\n  publish = "site"\n' })
  return { tree, assets, revision: digest(JSON.stringify([tree, [...assets]])).slice(0, 24) }
}

export const previewBranchPattern = /^hq-preview\/[a-z0-9-]{1,45}-[a-f0-9]{24}$/

export function githubPreviewClient({ repo, token, netlifySite, request = fetch }) {
  const api = `https://api.github.com/repos/${repo}`
  const owner = repo.split('/')[0]
  const previewContext = `netlify/${netlifySite}/deploy-preview`

  async function github(path, { method = 'GET', body, allowMissing = false, allowConflict = false } = {}) {
    const response = await request(api + path, {
      method,
      headers: { Authorization: `Bearer ${token}`, Accept: 'application/vnd.github+json', 'Content-Type': 'application/json', 'User-Agent': 'middleman-hq' },
      body: body === undefined ? undefined : JSON.stringify(body),
      signal: AbortSignal.timeout(8_000),
    })
    if (allowMissing && response.status === 404) return null
    if (allowConflict && [409, 422].includes(response.status)) return null
    if (!response.ok) throw new Error(`GitHub returned ${response.status}. Check the preview repository connection and permissions.`)
    return response.json()
  }

  async function privateRepo() {
    const repository = await github('')
    if (repository.visibility !== 'private') throw new Error('Generated site previews require a private GitHub repository.')
    return repository
  }

  function result(pr) {
    return {
      number: pr.number,
      githubUrl: `https://github.com/${repo}/pull/${pr.number}`,
      previewUrl: `https://deploy-preview-${pr.number}--${netlifySite}.netlify.app`,
    }
  }

  return {
    async create(draft, authorId, { tree, assets, revision } = previewFiles(draft)) {
      const { default_branch: base } = await privateRepo()
      const slug = slugify(draft.name).slice(0, 45) || 'site'
      const branch = `hq-preview/${slug}-${digest(JSON.stringify([authorId, draft.id, revision])).slice(0, 24)}`
      const query = new URLSearchParams({ state: 'open', head: `${owner}:${branch}`, base })
      const findPull = async () => (await github(`/pulls?${query}`))[0]
      const existing = await findPull()
      if (existing) return result(existing)

      const ref = `/git/ref/heads/${branch}`
      if (!await github(ref, { allowMissing: true })) {
        const parent = await github(`/git/ref/heads/${encodeURIComponent(base)}`)
        const entries = [...assets]
        for (let offset = 0; offset < entries.length; offset += 8) {
          const batch = entries.slice(offset, offset + 8)
          tree.push(...await Promise.all(batch.map(async ([path, content]) => {
            const { sha } = await github('/git/blobs', { method: 'POST', body: { content, encoding: 'base64' } })
            return { path: `site/${path}`, mode: '100644', type: 'blob', sha }
          })))
        }
        const { sha: treeSha } = await github('/git/trees', { method: 'POST', body: { tree } })
        const { sha } = await github('/git/commits', { method: 'POST', body: { message: 'Generate website preview from Middleman HQ', tree: treeSha, parents: [parent.object.sha] } })
        const created = await github('/git/refs', { method: 'POST', body: { ref: `refs/heads/${branch}`, sha }, allowConflict: true })
        if (!created && !await github(ref, { allowMissing: true })) throw new Error('GitHub could not create the preview branch. Try again.')
      }

      const pr = await github('/pulls', { method: 'POST', body: { title: `Website preview: ${draft.name.trim().slice(0, 100)}`, head: branch, base, draft: true,
        body: 'Generated from Middleman HQ for review. Netlify builds a Deploy Preview from this branch. Keep this pull request unmerged while under review.' }, allowConflict: true }) ?? await findPull()
      if (!pr) throw new Error('GitHub could not open the preview pull request. Try again.')
      return result(pr)
    },
    async status(number) {
      await privateRepo()
      const pr = await github(`/pulls/${number}`)
      if (!previewBranchPattern.test(pr.head?.ref) || pr.head?.repo?.full_name?.toLowerCase() !== repo.toLowerCase()) throw new Error('This is not an HQ website preview.')
      const { statuses } = await github(`/commits/${pr.head.sha}/status`)
      const state = statuses.find((check) => check.context === previewContext)?.state
      return { ...result(pr), state: state === 'success' ? 'ready' : ['failure', 'error'].includes(state) ? 'failed' : 'building' }
    },
  }
}
