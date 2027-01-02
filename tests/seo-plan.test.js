import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import api from '../netlify/functions/rankings.js'
import { sessionCookie } from '../netlify/lib/session.js'
import { getPage, isOpenAddress, isPublic, readHtml, readSite, useLookup } from '../netlify/lib/siteRead.js'
import { useStore, writeResearch, writeSeen } from '../netlify/lib/siteStore.js'
import { roomFor } from '../src/lib/rankings.js'
import { changesBetween, effects, movesFor, pageFor, planFor, serviceText, sharedTerms, siteView, targetsFor, visible } from '../src/lib/seoPlan.js'
import { readResult } from '../src/lib/research.js'
import { fakeAirtable, ids } from './fixtures.js'

const kid = 'rec' + 'K'.repeat(14)
const html = (title, h1, body = '', head = '') => `<!doctype html><html><head><title>${title}</title>${head}</head><body><header><nav><a href="/">Home</a><a href="/fargo-nd/">Fargo</a></nav></header><main><h1>${h1}</h1>${body}</main><footer><a href="tel:7015550100">Call</a></footer><script>var hidden = 'words'</script></body></html>`
let web, air
beforeEach(() => {
  useLookup(async () => [{ address: '93.184.215.14', family: 4 }])
  Object.assign(process.env, { GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 's', ADMIN_GITHUB_USERS: 'boss', SESSION_SECRET: 'x'.repeat(32), AIRTABLE_TOKEN: 't', AIRTABLE_BASE_ID: 'b' })
  const stores = new Map()
  useStore((name) => { const box = stores.get(name) || stores.set(name, new Map()).get(name); return { get: async (key) => box.has(key) ? JSON.parse(box.get(key)) : null, setJSON: async (key, value) => { box.set(key, JSON.stringify(value)) }, delete: async (key) => { box.delete(key) } } })
  web = {
    'https://heros.example/': html('Heros', 'Your heroes', '<a href="/fargo-nd/water-heater-repair/">Repair</a>'),
    'https://heros.example/fargo-nd/': html('Water Heaters in Fargo, ND', 'Water heaters in Fargo'),
    'https://heros.example/fargo-nd/water-heater-repair/': html('Water Heater Repair in Fargo, ND', 'Water Heater Repair in Fargo', '<h2>What does water heater repair cost?</h2><p>It depends on the part.</p><img src="/a.jpg" alt="A tank">'),
  }
  air = fakeAirtable()
  Object.assign(air.tables.Sites[0].fields, { 'Custom Domain': 'https://heros.example', Niches: [ids.niche] })
  Object.assign(air.tables, { Connections: [], 'Rank History': [{ id: 'recH', fields: { Date: '2026-12-25', Keyword: [kid] } }], Keywords: [{ id: kid, fields: { Keyword: 'water heater repair Fargo ND', Site: [ids.site], 'Search City': 'Fargo, ND', 'Last Checked': '2026-12-25' } }] })
  globalThis.fetch = async (input, options) => {
    const url = new URL(input)
    if (url.hostname === 'api.airtable.com') return air.handler(input, options)
    const page = web[url.href]
    if (page instanceof Response) return page.clone()
    return page ? new Response(page, { headers: { 'content-type': 'text/html' } }) : new Response('no', { status: 404 })
  }
})
const call = async (body, cookie = sessionCookie({ id: 1, login: 'boss' }).split(';')[0]) => {
  const res = await api(new Request('https://hq.example/api/rankings', { method: body ? 'POST' : 'GET', headers: { cookie, 'content-type': 'application/json' }, body: body && JSON.stringify(body) }))
  return { status: res.status, body: await res.json() }
}
const seen = { questions: ['How much does water heater repair cost?', 'How long does a water heater last?'], related: ['tankless water heater fargo', 'water heater repair near me'], posts: ['Reddit'], results: [{ site: 'yelp.com', link: 'https://www.yelp.com/x', kind: 'directory' }, { site: 'one.example', link: 'https://one.example/', kind: 'business' }, { site: 'two.example', link: 'https://two.example/', kind: 'business' }] }

test('a page is read the way Google gets it', () => {
  const page = readHtml(html('T', 'H', '<h2>Why us?</h2><p>two words</p><a href="/x.html">x</a><a href="https://other.example/">o</a>', '<meta name="robots" content="noindex"><link rel="canonical" href="https://old.example/"><script type="application/ld+json">{"@graph":[{"@type":"Plumber"}]}</script>'), 'https://heros.example/a/')
  assert.deepEqual([page.title, page.h1, page.h2, page.asks, page.links, page.menu, page.schema, page.tel, page.noindex], ['T', ['H'], ['Why us?'], ['Why us?'], ['/x'], ['/', '/fargo-nd'], ['Plumber'], true, true])
  assert.ok(!page.text.includes('hidden'))
  assert.match(visible(page, ['heros.example']), /noindex/)
  assert.match(visible({ ...page, noindex: false }, ['heros.example']), /old\.example/)
  assert.equal(visible({ ...page, noindex: false, canonical: 'https://www.heros.example/a' }, ['heros.example']), '')
})

test('only public https pages are opened, at every redirect', async () => {
  for (const address of ['http://a.example/', 'https://127.0.0.1/', 'https://[::1]/', 'https://localhost/', 'https://2130706433/', 'https://db.internal/', 'https://a.example:8443/', 'https://u:p@a.example/']) assert.equal(isPublic(new URL(address)), false, address)
  web['https://go.example/'] = new Response(null, { status: 302, headers: { location: 'http://169.254.169.254/latest' } })
  assert.equal(await getPage('https://go.example/'), null)
  for (const address of ['127.0.0.1', '10.1.2.3', '169.254.169.254', '192.168.1.1', '172.20.0.1']) assert.equal(isOpenAddress({ address, family: 4 }), false, address)
  for (const address of ['::1', 'fd00::1', 'fe80::1', '::ffff:127.0.0.1', '64:ff9b::7f00:1']) assert.equal(isOpenAddress({ address, family: 6 }), false, address)
  assert.ok(isOpenAddress({ address: '2606:4700::1111', family: 6 }))
  assert.ok(await getPage('https://heros.example/'))
  useLookup(async () => [{ address: '93.184.215.14', family: 4 }, { address: '10.0.0.5', family: 4 }])
  assert.equal(await getPage('https://heros.example/'), null)
})

test('the page about the service and city is found, and the plan says what is missing', async () => {
  const site = await readSite(['https://heros.example'], null, '2026-12-26')
  assert.equal(site.pages.length, 3)
  const k = { id: kid, keyword: 'water heater repair Fargo ND', city: 'Fargo, ND', site: 'Heros', page: '', position: null, map: null, checked: '2026-12-25', features: ['Map pack'], history: [], seen }
  assert.deepEqual([pageFor(k, site.pages).page.path, pageFor(k, site.pages).exact], ['/fargo-nd/water-heater-repair/', true])
  const plan = planFor(k, site, { rivals: { at: '', words: 1000, pages: [], terms: [{ text: 'anode rod', sites: 2 }] } })
  assert.deepEqual(plan.missing.questions, ['How long does a water heater last?'])
  assert.deepEqual(plan.missing.topics, ['tankless water heater fargo'])
  assert.deepEqual(plan.missing.terms.map((item) => item.text), ['anode rod'])
  assert.deepEqual([plan.lists, plan.posts[0].place, plan.posts[0].why], [[], 'Yelp', 'On page one for this search now'])
  assert.match(plan.checks.find((item) => item.label.startsWith('It says enough')).fix, /800 useful words/)
  // A saved post stays on the list, however many other places Google shows.
  const busy = { ...k, features: ['Videos', 'Forums'], seen: { ...seen, posts: ['Instagram', 'TikTok'] } }
  assert.deepEqual(planFor(busy, site, { posts: { Medium: { url: 'https://medium.com/x', date: '2026-12-20' } } }).posts.map((item) => item.place), ['Instagram', 'Yelp', 'X', 'LinkedIn', 'Facebook', 'TikTok', 'YouTube', 'Reddit', 'Quora', 'Medium'])
  const none = { ...k, keyword: 'sewer repair Fargo ND' }
  assert.match(movesFor({ ...none, plan: planFor(none, site) })[0], /^Make a page/)
  assert.deepEqual(movesFor({ ...k, plan: planFor(k, null) }), [])
  // A state that ends in s is still only the place.
  const topeka = { ...k, keyword: 'water heater repair Topeka KS', city: 'Topeka, KS' }
  assert.equal(pageFor(topeka, [{ ...site.pages[0], path: '/t', title: 'Water Heater Repair Topeka', h1: [] }]).exact, true)
})

test('changes are noticed once, and shown next to the ranking before and after', async () => {
  const one = await readSite(['https://heros.example'], null, '2026-12-26')
  assert.deepEqual(one.changes, [])
  web['https://heros.example/fargo-nd/water-heater-repair/'] = html('Water Heater Repair Fargo', 'Water Heater Repair in Fargo', `<p>${'more '.repeat(80)}</p>`)
  const two = await readSite(['https://heros.example'], one, '2027-01-03')
  assert.deepEqual(two.changes.map((item) => item.what), ['New title: “Water Heater Repair Fargo”', '69 words added'])
  assert.equal((await readSite(['https://heros.example'], two, '2027-01-04')).changes.length, 2)
  const shown = effects({ history: [{ date: '2027-01-01', position: null }, { date: '2027-01-08', position: 22 }] }, '/fargo-nd/water-heater-repair', two.changes, { Reddit: { url: 'x', date: '2027-01-09' } })
  assert.deepEqual(shown.map((item) => [item.what, item.before, item.after]), [['Posted on Reddit', 22, undefined], ['New title: “Water Heater Repair Fargo”', null, 22], ['69 words added', null, 22]])
  web = {}
  const down = await readSite(['https://heros.example'], two, '2027-01-05')
  assert.ok(down.problem && down.pages.length === 3)
  assert.deepEqual(changesBetween(null, two.pages, 'x'), [])
})

test('keywords to add come from Campaigns first, then own pages, without repeats', () => {
  const k = { keyword: 'water heater repair Fargo ND', city: 'Fargo, ND', seen }
  const list = targetsFor({ pages: [{ path: '/fargo-nd/water-heater-repair/' }, { path: '/fargo-nd/water-heater-installation/' }, { path: '/fargo-nd/about/' }] }, [k], [{ ideas: ['tankless repair'], checks: { a: { city: 'Fargo', state: 'ND', keyword: 'drain cleaning', room: 70 }, b: { city: 'Reno', state: 'NV', keyword: 'x y', room: 90 } } }])
  assert.deepEqual(list.map((item) => item.keyword), ['drain cleaning Fargo ND', 'water heater installation Fargo ND', 'tankless water heater Fargo ND', 'tankless repair Fargo ND'])
  assert.equal(serviceText('Drywall repair in Dallas, TX', 'Dallas', 'TX'), 'Drywall repair')
  assert.deepEqual([roomFor(11, 250), roomFor(20, 250), roomFor(3)], [5, 0, null])
  assert.equal(readResult({ title: 'Drywall Repair Dallas', link: 'https://a.example' }, { keyword: 'drywall repair Dallas TX', city: 'Dallas', state: 'TX' }).exact, true)
})

test('words several page one businesses share are kept, and the search itself is not', () => {
  const terms = sharedTerms(['We check the anode rod and the gas valve in Fargo.', 'Your anode rod and gas valve wear out.', 'Call us for water heater repair.'], { keyword: 'water heater repair Fargo ND', city: 'Fargo', state: 'ND' }).map((item) => item.text)
  assert.deepEqual(terms.sort(), ['anode rod', 'gas valve'])
})

test('the page serves plans, and every new action needs a sign-in', async () => {
  for (const body of [{ action: 'readSite', siteId: ids.site }, { action: 'compare', id: kid }, { action: 'posted', id: kid, place: 'Reddit', url: 'https://reddit.com/x' }]) assert.equal((await call(body, '')).status, 401)
  await writeSeen({ [kid]: seen })
  await writeResearch(ids.niche, { keyword: 'x', states: {}, ideas: ['gas line repair'], checks: {} })
  web['https://one.example/'] = html('One', 'One', `<p>${'The anode rod needs care. '.repeat(40)}</p>`)
  web['https://two.example/'] = html('Two', 'Two', `<p>${'Ask about your anode rod today. '.repeat(40)}</p>`)
  assert.equal((await call()).body.keywords[0].plan.read, false)
  assert.equal((await call({ action: 'readSite', siteId: ids.site })).status, 200)
  assert.equal((await call({ action: 'compare', id: kid })).status, 200)
  assert.equal((await call({ action: 'posted', id: kid, place: 'Reddit', url: 'javascript:alert(1)' })).status, 400)
  assert.equal((await call({ action: 'posted', id: kid, place: 'Myspace', url: 'https://a.example/' })).status, 400)
  assert.equal((await call({ action: 'posted', id: kid, place: 'Reddit', url: 'https://reddit.com/x' })).status, 200)
  const { body } = await call()
  const { plan } = body.keywords[0]
  assert.equal(plan.page.path, '/fargo-nd/water-heater-repair/')
  assert.equal(plan.rivals.pages.length, 2)
  assert.ok(plan.missing.terms.some((item) => item.text === 'anode rod'))
  assert.equal(plan.posts.find((item) => item.place === 'Reddit').done.url, 'https://reddit.com/x')
  assert.equal(body.sites[ids.site].view.pages, 3)
  assert.ok(body.sites[ids.site].targets.some((item) => item.keyword === 'gas line repair Fargo ND'))
  assert.ok(!JSON.stringify(body).includes('wear out') && !JSON.stringify(body).includes('needs care'))
  await call({ action: 'posted', id: kid, place: 'Reddit', url: null })
  assert.equal((await call()).body.keywords[0].plan.posts.find((item) => item.place === 'Reddit').done, null)
})

test('a website gets a percent for each thing on the build list', () => {
  const page = (path, title, more = {}) => ({ ...readHtml(html(title, title, '<p>two words</p>'), `https://x.example${path}`), ...more })
  const k = { id: 'a', keyword: 'water heater repair Fargo ND', city: 'Fargo, ND', features: [], seen }
  const site = (host, pages) => ({ hosts: [host], at: '', pages, changes: [] })
  const weak = siteView(site('heros.example', [page('/', 'Heros'), page('/contact/', 'Contact')]), [k])
  const pct = (view, start) => view.checks.find((item) => item.label.startsWith(start)).pct
  assert.deepEqual([pct(weak, 'Web address'), pct(weak, 'Service pages'), pct(weak, 'Keywords'), pct(weak, 'Semantic')], [0, 0, 0, 0])
  const full = { words: 900, images: 2, bare: 0, form: true, h2: ['Water heater repair costs', 'How long does a water heater last?', 'Tankless water heater', 'Areas'], asks: ['How much does water heater repair cost?', 'How long does a water heater last?'], links: ['/fargo-nd', '/fargo-nd/water-heater-repair', '/moorhead-mn', '/water-heater-repair-wichita-ks'], schema: ['Plumber'], social: { x: 'https://x.com/heros' } }
  const strong = siteView(site('www.waterheaterrepairfargo.example'.slice(4), [page('/', 'Water Heater Repair', full), page('/fargo-nd/', 'Water Heaters in Fargo', full), page('/fargo-nd/water-heater-repair/', 'Water Heater Repair in Fargo', full), page('/moorhead-mn/', 'Water Heaters in Moorhead', full), page('/water-heater-repair-wichita-ks/', 'Water Heater Repair in Wichita', full), page('/guides/water-heater-cost/', 'What a water heater costs', full)]), [k])
  assert.deepEqual([pct(strong, 'Web address'), pct(strong, 'Keywords'), pct(strong, 'Location'), pct(strong, 'Service pages'), pct(strong, 'Topical'), pct(strong, 'Social')], [100, 100, 20, 7, 33, 20])
  assert.ok(strong.score > weak.score + 30 && strong.score < 100)
  assert.deepEqual(strong.social.filter((item) => item.url).map((item) => item.name), ['X'])
  assert.equal(strong.next.length, 3)
})

test('the five main places come first, led by the ones on page one', () => {
  const k = { id: 'a', keyword: 'water heater repair Fargo ND', city: 'Fargo, ND', features: [], history: [], seen }
  assert.deepEqual(planFor(k, null, { posts: { Medium: { url: 'https://m', date: '2026-12-01' } } }).posts.map((item) => item.place), ['Yelp', 'X', 'LinkedIn', 'Instagram', 'Facebook', 'Reddit', 'Medium'])
  const page = readHtml(html('T', 'H', '<a href="https://www.facebook.com/sharer/sharer.php?u=1">s</a><a href="https://www.facebook.com/heros/">f</a>'), 'https://x.example/')
  assert.deepEqual(page.social, { facebook: 'https://www.facebook.com/heros/' })
})
