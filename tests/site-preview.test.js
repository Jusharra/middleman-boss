import assert from 'node:assert/strict'
import test from 'node:test'
import { newDraft } from '../src/lib/siteGenerator.js'
import { githubPreviewClient, previewFiles } from '../netlify/lib/sitePreview.js'

function draft() {
  const value = newDraft({ name: 'Dayton Concrete', city: 'Dayton', state: 'OH', keyword: 'concrete repair', domain: 'https://example.com', phone: '' }, 'project', 'test-draft')
  value.logo = 'data:image/png;base64,YWJj'
  return value
}

test('exports existing page routes, SEO and deduplicated media with preview protections', () => {
  const site = draft()
  const output = previewFiles(site)
  assert.equal(output.assets.size, 1)
  const pages = output.tree.filter(({ path }) => path.endsWith('.html'))
  assert.deepEqual(pages.map(({ path }) => path), ['site/index.html', 'site/dayton-oh/index.html', 'site/dayton-oh/concrete-repair/index.html', 'site/contact/index.html'])
  for (const { content } of pages) {
    assert.match(content, /rel="canonical"/)
    assert.match(content, /src="\/assets\/[a-f0-9]{24}\.png"/)
    assert.match(content, /<button class="primary" disabled>/)
  }
  const headers = output.tree.find(({ path }) => path === 'site/_headers').content
  assert.match(headers, /X-Robots-Tag: noindex, nofollow/)
  assert.match(headers, /form-action 'none'/)
  assert.equal(previewFiles({ ...site }).revision, output.revision)
  assert.notEqual(previewFiles({ ...site, headline: 'Updated headline' }).revision, output.revision)
})

test('one click writes only a preview ref and opens a draft pull request; retries reuse it', async () => {
  const calls = []
  let pull
  const request = async (uri, options) => {
    const url = new URL(uri)
    const path = url.pathname.replace('/repos/owner/preview', '')
    const body = options.body && JSON.parse(options.body)
    calls.push({ path, method: options.method, body })
    if (!path) return Response.json({ visibility: 'private', default_branch: 'main' })
    if (path === '/pulls' && options.method === 'GET') return Response.json(pull ? [pull] : [])
    if (path.startsWith('/git/ref/heads/hq-preview/')) return new Response(null, { status: 404 })
    if (path === '/git/ref/heads/main') return Response.json({ object: { sha: 'base-sha' } })
    if (path === '/git/blobs') return Response.json({ sha: 'logo-sha' })
    if (path === '/git/trees') return Response.json({ sha: 'tree-sha' })
    if (path === '/git/commits') return Response.json({ sha: 'commit-sha' })
    if (path === '/git/refs') return Response.json({ ref: body.ref })
    if (path === '/pulls' && options.method === 'POST') {
      pull = { number: 42, head: { ref: body.head, repo: { full_name: 'owner/preview' }, sha: 'commit-sha' } }
      return Response.json(pull)
    }
    if (path === '/pulls/42') return Response.json(pull)
    if (path === '/commits/commit-sha/status') return Response.json({ statuses: [{ context: 'netlify/example/deploy-preview', state: 'success' }] })
    assert.fail(path)
  }
  const client = githubPreviewClient({ repo: 'owner/preview', token: 'dummy', netlifySite: 'example', request })
  const created = await client.create(draft(), 8)
  assert.equal(created.previewUrl, 'https://deploy-preview-42--example.netlify.app')
  assert.match(calls.find(({ path }) => path === '/git/refs').body.ref, /^refs\/heads\/hq-preview\//)
  assert.equal(calls.find(({ path, method }) => path === '/pulls' && method === 'POST').body.draft, true)
  assert.deepEqual(await client.create(draft(), 8), created)
  assert.equal(calls.filter(({ path }) => path === '/git/refs').length, 1)
  assert.equal((await client.status(42)).state, 'ready')
})

test('refuses a public repository before transmitting artifacts', async () => {
  let calls = 0
  const client = githubPreviewClient({ repo: 'owner/preview', token: 'dummy', netlifySite: 'example',
    request: async () => { calls++; return Response.json({ visibility: 'public', default_branch: 'main' }) } })
  await assert.rejects(client.create(draft(), 8), /require a private/)
  assert.equal(calls, 1)
})
