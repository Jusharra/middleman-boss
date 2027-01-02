import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { createHash, randomUUID } from 'node:crypto'
import drafts from '../netlify/functions/site-drafts.js'
import publish from '../netlify/functions/site-publish.js'
import quote from '../netlify/functions/quote.js'
import editor from '../netlify/functions/site-editor.js'
import { sessionCookie } from '../netlify/lib/session.js'
import { useStore } from '../netlify/lib/siteStore.js'
import { applyCopy, copyRequest, LAUNCH, launchCity, sampleCopy, unwrittenPages } from '../src/lib/cityPages.js'
import { planFor, withIds } from '../src/lib/nichePlans.js'
import { newDraft } from '../src/lib/siteGenerator.js'
import { fakeAirtable, ids } from './fixtures.js'

const hq = 'https://hq.example'
const netlifyId = '11111111-2222-3333-4444-555555555555'
const photo = `data:image/png;base64,${Buffer.from('a photo').toString('base64')}`
const cookie = () => sessionCookie({ id: 1, login: 'boss' }).split(';')[0]
const call = async (handler, path, body, headers = {}) => {
  const answer = await handler(new Request(hq + path, { headers: { cookie: cookie(), origin: hq, ...headers }, ...(body && { method: 'POST', body: JSON.stringify(body) }) }))
  return { status: answer.status, data: await answer.json() }
}
const send = (fields, headers) => quote(new Request(`${hq}/api/quote`, { method: 'POST', headers, body: new URLSearchParams(fields) }))

let air
let netlify
beforeEach(() => {
  Object.assign(process.env, { GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 'shh', ADMIN_GITHUB_USERS: '1', SESSION_SECRET: 'x'.repeat(32), AIRTABLE_TOKEN: 't', AIRTABLE_BASE_ID: 'b' })
  delete process.env.HQ_PREVIEW_NETLIFY_TOKEN
  const stores = {}
  useStore((name) => {
    const items = stores[name] ||= new Map()
    return {
      async set(key, data, { onlyIfMatch, onlyIfNew } = {}) {
        const there = items.get(key)
        if ((onlyIfNew && there) || (onlyIfMatch && there?.etag !== onlyIfMatch)) return { modified: false }
        const etag = randomUUID()
        items.set(key, { data, etag })
        return { modified: true, etag }
      },
      setJSON(key, value) { return this.set(key, JSON.stringify(value)) },
      async get(key, options) { const data = items.get(key)?.data; return data === undefined ? null : options?.type === 'json' ? JSON.parse(data) : data },
      async getWithMetadata(key) { return items.get(key) || null },
      async delete(key) { items.delete(key) },
    }
  })
  air = fakeAirtable()
  Object.assign(air.tables, { 'Website Drafts': [], Connections: [] })
  netlify = { sites: 0, online: {}, deploys: 0, failUpload: false, taken: [] }
  let pending
  globalThis.fetch = async (to, options = {}) => {
    const url = new URL(String(to))
    if (url.host === 'api.airtable.com') return air.handler(to, options)
    if (url.host.endsWith('.netlify.app')) { const page = netlify.online[`${url.pathname}index.html`]; return page ? new Response(page) : new Response('', { status: 404 }) }
    assert.equal(url.host, 'api.netlify.com')
    if (options.headers.Authorization !== `Bearer ${'n'.repeat(40)}`) return new Response('', { status: 401 })
    const path = url.pathname.replace('/api/v1', '')
    if (path === '/sites' && options.method === 'POST') {
      const { name } = JSON.parse(options.body)
      if (netlify.taken.includes(name)) return new Response('', { status: 422 })
      netlify.sites++
      return Response.json({ id: netlifyId, name, ssl_url: `https://${name}.netlify.app` })
    }
    if (path === '/sites') return Response.json([])
    if (path === `/sites/${netlifyId}/deploys`) {
      pending = { files: JSON.parse(options.body).files }
      netlify.deploys++
      return Response.json({ id: 'a'.repeat(24), state: 'uploading', required: Object.values(pending.files) })
    }
    if (options.method === 'PUT') {
      if (netlify.failUpload) return new Response('', { status: 500 })
      const file = decodeURIComponent(path.split('/files')[1])
      assert.equal(createHash('sha1').update(options.body).digest('hex'), pending.files[file])
      netlify.online[file] = Buffer.from(options.body).toString()
      return Response.json({})
    }
    if (path === `/deploys/${'a'.repeat(24)}`) return Response.json({ state: 'ready' })
    throw new Error(`Unexpected ${options.method} ${path}`)
  }
})

function written() {
  let draft = newDraft({ name: 'Coastal Blast', city: 'Corpus Christi', state: 'TX', keyword: 'Sandblasting', nicheId: ids.niche }, 'concrete', 'draft-1', withIds(planFor('Sandblasting')))
  const city = launchCity(draft)
  draft = applyCopy(draft, LAUNCH, sampleCopy(copyRequest(draft, city, unwrittenPages(draft, LAUNCH))))


  return { ...draft, launch: { ...draft.launch, facts: (draft.launch.facts || []).map((fact) => ({ ...fact, ok: true })) } }
}
const save = async (draft, version) => (await call(drafts, '/api/site-drafts', { action: 'save', draft, version, list: true })).data.version
const live = async () => {
  air.tables.Connections.length = 0
  assert.equal((await call(publish, '/api/site-publish', { action: 'connect', token: 'n'.repeat(40) })).status, 200)
  const version = await save(written())
  const done = await call(publish, '/api/site-publish', { action: 'publish', id: 'draft-1', version })
  assert.equal(done.status, 200, done.data.error)
  return { ...done.data, version }
}

test('drafts save in HQ with their photos, and an older copy cannot overwrite a newer one', async () => {
  const { data } = await call(drafts, '/api/site-drafts', { action: 'photo', data: photo })
  const draft = { ...written(), heroPhoto: data.ref }
  const first = await save(draft)
  const second = await call(drafts, '/api/site-drafts', { action: 'save', draft: { ...draft, name: 'New name' }, version: first, list: true })
  assert.equal(second.status, 200)
  const old = await call(drafts, '/api/site-drafts', { action: 'save', draft, version: first })
  assert.equal(old.status, 409)
  assert.equal(old.data.conflict, true)
  const opened = (await call(drafts, '/api/site-drafts?id=draft-1')).data
  assert.equal(opened.draft.name, 'New name')
  assert.equal((await call(drafts, `/api/site-drafts?photo=${opened.draft.heroPhoto}`)).data.data, photo)
  const list = (await call(drafts, '/api/site-drafts')).data.drafts
  assert.equal(list.length, 1)
  assert.equal(list[0].place, 'Corpus Christi, TX')
  assert.equal((await call(drafts, '/api/site-drafts', { action: 'save', draft: { ...draft, heroPhoto: photo }, version: opened.version })).status, 422)
  assert.equal((await call(drafts, '/api/site-drafts', { action: 'delete', id: 'draft-1' })).status, 200)
  assert.equal(air.tables['Website Drafts'].length, 0)
})

test('only a signed-in person on HQ can save, publish or connect Netlify', async () => {
  for (const handler of [drafts, publish]) {
    assert.equal((await call(handler, '/api/x', { action: 'save' }, { cookie: '' })).status, 401)
    assert.equal((await call(handler, '/api/x', { action: 'save' }, { origin: 'https://evil.example' })).status, 403)
  }
  const wrong = await call(publish, '/api/site-publish', { action: 'connect', token: 'w'.repeat(40) })
  assert.equal(wrong.status, 422)
  assert.equal(air.tables.Connections.length, 0)
})

test('publishing puts every page online once, and links the website and its niche', async () => {
  const done = await live()
  assert.ok(done.pages >= 15)
  assert.equal(netlify.sites, 1)
  const home = netlify.online['/index.html']
  assert.match(home, /action="https:\/\/hq\.example\/api\/quote"/)
  assert.match(home, /rel="canonical" href="https:\/\/coastal-blast\.netlify\.app\/"/)
  assert.ok(netlify.online['/thank-you/index.html'])
  const key = air.tables.Connections[0].fields.Key
  assert.ok(key.startsWith('v1.') && !key.includes('nnnn'))
  const site = air.tables.Sites.find((row) => row.fields['Netlify Site ID'] === netlifyId)
  assert.equal(site.fields.Status, 'Live')
  assert.deepEqual(air.tables.Niches[0].fields.Site, [site.id])
  assert.equal(air.tables['Website Drafts'][0].fields.Status, 'Live')
  assert.equal((await call(publish, `/api/site-publish?deploy=${done.deploy}`)).data.state, 'ready')
  assert.equal((await call(publish, '/api/site-publish', { action: 'publish', id: 'draft-1', version: done.version })).status, 200)
  assert.equal(netlify.sites, 1)
  assert.equal(air.tables.Sites.length, 2)
  assert.equal((await call(drafts, '/api/site-drafts', { action: 'delete', id: 'draft-1' })).status, 422)
})

test('a failed upload can be tried again without making a second website', async () => {
  netlify.taken = ['coastal-blast']
  await call(publish, '/api/site-publish', { action: 'connect', token: 'n'.repeat(40) })
  const version = await save(written())
  netlify.failUpload = true
  assert.equal((await call(publish, '/api/site-publish', { action: 'publish', id: 'draft-1', version })).status, 422)
  assert.equal(air.tables.Sites.length, 1)
  netlify.failUpload = false
  const again = await call(publish, '/api/site-publish', { action: 'publish', id: 'draft-1', version })
  assert.equal(again.status, 200)
  assert.equal(again.data.url, 'https://coastal-blast-corpus-christi-tx.netlify.app')
  assert.equal(netlify.sites, 1)
})

test('an unwritten draft or an old copy is not published', async () => {
  await call(publish, '/api/site-publish', { action: 'connect', token: 'n'.repeat(40) })
  const empty = newDraft({ name: 'Empty', city: 'Dayton', state: 'OH', keyword: 'Sandblasting' }, 'concrete', 'draft-2', withIds(planFor('Sandblasting')))
  const version = await save(empty)
  const refused = await call(publish, '/api/site-publish', { action: 'publish', id: 'draft-2', version })
  assert.equal(refused.status, 422)
  assert.match(refused.data.error, /Write the home page/)
  assert.equal((await call(publish, '/api/site-publish', { action: 'publish', id: 'draft-2', version: 'older' })).status, 409)
  assert.equal(netlify.sites, 0)
})

test('a published website opens in Quick Edit, can be changed and undone, and the builder does not wipe those changes', async () => {
  const { siteId, version } = await live()
  const opened = await call(editor, `/api/site-editor?site=${siteId}`)
  assert.equal(opened.status, 200, opened.data.error)
  assert.equal(opened.data.connected, true)
  const before = netlify.online['/index.html']
  const changed = await call(editor, '/api/site-editor', { action: 'publish', site: siteId, words: [{ from: 'Coastal Blast', to: 'Gulf Blast' }] })
  assert.equal(changed.status, 200, changed.data.error)
  assert.match(netlify.online['/index.html'], /Gulf Blast/)
  const refused = await call(publish, '/api/site-publish', { action: 'publish', id: 'draft-1', version })
  assert.equal(refused.status, 422)
  assert.equal(refused.data.edited, true)
  assert.equal((await call(editor, '/api/site-editor', { action: 'undo', site: siteId })).status, 200)
  assert.equal(netlify.online['/index.html'], before)
  assert.equal((await call(editor, '/api/site-editor', { action: 'undo', site: siteId })).status, 422)
  assert.equal((await call(publish, '/api/site-publish', { action: 'publish', id: 'draft-1', version })).status, 200)
})

test('a website that goes back to its Netlify address publishes with that address', async () => {
  const { siteId, version } = await live()
  const site = air.tables.Sites.find((row) => row.id === siteId)
  const again = async () => (await call(publish, '/api/site-publish', { action: 'publish', id: 'draft-1', version })).data.url
  site.fields['Custom Domain'] = 'https://coastalblast.example'
  assert.equal(await again(), 'https://coastalblast.example')
  delete site.fields['Custom Domain']
  assert.equal(await again(), 'https://coastal-blast.netlify.app')
  assert.match(netlify.online['/index.html'], /canonical" href="https:\/\/coastal-blast\.netlify\.app\/"/)
})

test('two tabs with the same draft cannot overwrite each other, and a photo that fails to load is not lost', async () => {
  const server = globalThis.fetch
  let photosDown = false
  globalThis.fetch = (to, options) => {
    if (!String(to).startsWith('/api/')) return server(to, options)
    if (photosDown && to.includes('photo=')) return Response.json({ error: 'Busy' }, { status: 502 })
    return drafts(new Request(hq + to, { ...options, headers: { cookie: cookie(), origin: hq } }))
  }
  const [a, b] = await Promise.all(['a', 'b'].map((tab) => import(`../src/lib/draftSync.js?tab=${tab}`)))
  const draft = { ...written(), heroPhoto: photo }
  await a.saveToHq(draft)
  const opened = await b.openFromHq(draft.id)
  b.remember(draft.id, { version: opened.version })
  assert.equal(opened.draft.heroPhoto, photo)
  await a.saveToHq({ ...draft, name: 'From tab A' })
  await assert.rejects(b.saveToHq({ ...opened.draft, name: 'From tab B' }), { conflict: true })
  // The copy kept in the browser remembers which version it came from.
  const kept = b.pack({ ...opened.draft, name: 'From tab B' })
  const c = await import('../src/lib/draftSync.js?tab=c')
  await assert.rejects(c.saveToHq(c.unpack(kept)), { conflict: true })
  photosDown = true
  await assert.rejects(c.openFromHq(draft.id), /Busy/)
})

test('quote requests from a live website become new clients', async () => {
  const fields = { site: 'draft-1', page: '/', city: 'Corpus Christi, TX', service: 'Rust removal', name: 'Ann', phone: '(361) 555-1234', request: 'A gate' }
  assert.equal((await send(fields)).status, 404)
  await live()
  const count = air.tables.Opportunities.length
  const sent = await send(fields)
  assert.equal(sent.status, 303)
  assert.equal(sent.headers.get('location'), 'https://coastal-blast.netlify.app/thank-you/')
  const lead = air.tables.Opportunities.at(-1).fields
  assert.equal(lead.Stage, 'New Lead')
  assert.match(lead.Notes, /^City: Corpus Christi, TX\n/)
  assert.equal((await send({ ...fields, website: 'spam' })).status, 303)
  assert.equal((await send({ ...fields, phone: '123' })).status, 400)
  assert.equal(air.tables.Opportunities.length, count + 1)
})
