import assert from 'node:assert/strict'
import test from 'node:test'
import { cloneDraft, newDraft, generatedSiteFiles } from '../src/lib/siteGenerator.js'
import { netlifyPreviewClient, previewFiles } from '../netlify/lib/sitePreview.js'

const deployId = '683672130ceb19ae00164a16'
const siteId = 'ae832be5-02f7-45ec-ab84-0f928cc109de'
const ready = { id: deployId, site_id: siteId, state: 'ready', deploy_ssl_url: 'https://683672130ceb19ae00164a16--example.netlify.app', context: 'deploy-preview' }

function draft() {
  const value = newDraft({ name: 'Dayton Concrete', city: 'Dayton', state: 'OH', keyword: 'concrete repair', domain: 'https://example.com', phone: '' }, 'project', 'test-draft')
  value.logo = 'data:image/png;base64,YWJj'
  return value
}

test('preview packages the existing routes, deduplicates media, and excludes indexable controls', () => {
  const files = previewFiles(draft())
  assert.deepEqual(Object.keys(files).filter((path) => path.endsWith('.html')), ['index.html', 'dayton-oh/index.html', 'dayton-oh/concrete-repair/index.html', 'contact/index.html'])
  assert.equal(Object.keys(files).filter((path) => path.startsWith('assets/')).length, 1)
  assert.match(files['index.html'], /rel="canonical"/)
  assert.match(files['index.html'], /src="\/assets\/[a-f0-9]{24}\.png"/)
  assert.match(files['index.html'], /<button class="primary" disabled>/)
  assert.match(files._headers, /X-Robots-Tag: noindex, nofollow/)
  assert.match(files._headers, /form-action 'none'/)
  assert.match(files['robots.txt'], /Disallow: \//)
  assert.equal(files['sitemap.xml'], undefined)
})

test('deploys static files directly as a Netlify draft and checks the resulting URL', async () => {
  const calls = []
  let digest
  const request = async (url, options) => {
    calls.push({ url, method: options.method, body: options.body })
    assert.match(url, /^https:\/\/api\.netlify\.com\/api\/v1\//)
    if (options.method === 'POST') {
      const manifest = JSON.parse(options.body)
      assert.equal(manifest.draft, true)
      digest = manifest.files['/index.html']
      assert.match(digest, /^[a-f0-9]{40}$/)
      return Response.json({ ...ready, state: 'uploading', required: [digest] })
    }
    if (options.method === 'PUT') return new Response(null, { status: 200 })
    return Response.json(ready)
  }
  const client = netlifyPreviewClient({ siteId, token: 'example', request })
  assert.deepEqual(await client.create(draft()), { id: deployId, state: 'building' })
  assert.match(calls[1].url, new RegExp(`/deploys/${deployId}/files/index.html$`))
  assert.match(calls[1].body.toString(), /<h1>concrete repair in Dayton, OH<\/h1>/)
  assert.equal((await client.status(deployId)).previewUrl, ready.deploy_ssl_url)
})

test('rejects a Netlify production result or a deploy from another site', async () => {
  for (const deploy of [{ ...ready, context: 'production' }, { ...ready, site_id: 'other' }, { ...ready, published_at: '2026-12-31' }]) {
    const client = netlifyPreviewClient({ siteId, token: 'example', request: async () => Response.json(deploy) })
    await assert.rejects(client.create(draft()), /did not return an unpublished deploy/)
  }
})

test('cloning starts independent local routes and leaves source details behind', () => {
  const source = { ...draft(), phone: '9375550142', businessAddress: 'Private address', testimonial: { quote: 'Original review', credit: 'Original customer' }, locations: [{ id: 'old-town', city: 'Kettering', state: 'OH' }] }
  const copy = cloneDraft(source, { name: 'Troy Concrete', city: 'Troy', state: 'OH' }, 'clone-id')
  assert.equal(copy.clonedFrom, source.id)
  assert.equal(copy.templateId, source.templateId)
  assert.equal(copy.territoryId, 'clone-id:troy-oh')
  assert.deepEqual(copy.services.map(({ title }) => title), source.services.map(({ title }) => title))
  const files = generatedSiteFiles(copy)
  assert.ok(files['troy-oh/concrete-repair/index.html'])
  assert.doesNotMatch(files['index.html'], /Dayton|Original review|Private address|9375550142/)
  assert.ok(generatedSiteFiles(source)['kettering-oh/index.html'])
})

test('homepage reviews link to the review source and do not repeat across service pages', () => {
  const source = { ...draft(), testimonial: { quote: 'Approved review text', credit: 'Reviewer', source: 'https://g.page/r/example/review' } }
  const files = generatedSiteFiles(source)
  assert.match(files['index.html'], /<h2 id="reviews-title">Customer reviews<\/h2>/)
  assert.match(files['index.html'], /https:\/\/g\.page\/r\/example\/review/)
  assert.doesNotMatch(files['dayton-oh/concrete-repair/index.html'], /Approved review text|<h2>Services<\/h2>/)
  assert.match(files['dayton-oh/concrete-repair/index.html'], /<summary>Services<\/summary>/)
})
