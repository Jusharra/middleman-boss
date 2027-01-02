import test from 'node:test'
import assert from 'node:assert/strict'
import { addPages, madePages, readShell } from '../netlify/lib/sitePages.js'
import { gzipSync } from 'node:zlib'
import { buildChanges, unpack } from '../netlify/lib/siteRepo.js'
import { findProof } from '../netlify/lib/siteProof.js'
import { addTowns } from '../src/lib/cityPages.js'
import { blankPlan, newPages, pageData, planState, planView, readPages, withoutLive } from '../src/lib/livePages.js'

const home = '<html lang="en"><head><link rel="stylesheet" href="style.css"><script src="menu.js"></script></head><body class="dark"><header><a href="index.html">Bob</a><a href="#quote">Get a quote</a><a href="tel:+15552223333">Call</a></header><main><h1>Ovens</h1></main><footer><a href="services/oven.html">Oven</a></footer></body></html>'
const files = { 'index.html': home, 'style.css': 'a{}', 'services/oven.html': home, 'sitemap.xml': '<urlset><url><loc>https://bob.example/</loc></url></urlset>' }
const live = { name: 'Bob', services: [{ path: '/services/oven.html', title: 'Oven' }] }

function plan() {
  let view = planView(blankPlan('s1', { keyword: 'Appliance repair', city: 'Fresno', state: 'CA' }), live)
  view = { ...view, services: [...view.services, { id: 'service-a', title: 'Oven', text: '' }, { id: 'service-b', title: 'Washer', text: '' }], extraPages: [{ id: 'page-g', kind: 'article', title: 'How long does an oven last?', text: '', serviceId: 'live/services/oven.html' }] }
  view = addTowns(view, [{ city: 'Clovis', state: 'CA' }], () => 'town')
  const words = { intro: 'We fix <b>washers</b> {now}.', sections: [{ heading: 'What we do', text: 'Parts & work' }], faqs: [{ question: 'When?', answer: 'Today' }] }
  return { ...view, pageContent: { ...view.pageContent, 'service-b': words, 'page-g': words, town: words } }
}

test('new pages skip what is live, never reuse an address, and wait for facts', () => {
  const view = plan()
  const pages = newPages(view, ['/', '/services/oven.html'])
  assert.deepEqual(pages.map((page) => page.id).sort(), ['page-g', 'service-a', 'service-b', 'town'])
  assert.equal(pages.find((page) => page.id === 'service-a').path, '/services/oven-2/')
  assert.ok(!withoutLive(view).services.some((item) => item.live))
  assert.deepEqual(planState(view, pages).empty.map((page) => page.id), ['service-a'])
  const open = { ...view, locations: view.locations.map((item) => ({ ...item, facts: [{ text: 'x', ok: false }] })) }
  assert.deepEqual(planState(open, pages).waiting.map((page) => page.id), ['town'])
  assert.equal(pageData(view, pages.find((page) => page.id === 'page-g')).about.path, '/services/oven.html')
})

test('a guide links to a new service only at the address it goes live at', () => {
  const view = { ...plan(), extraPages: [{ id: 'page-g', kind: 'article', title: 'How long?', text: '', serviceId: 'service-a' }] }
  const pages = newPages(view, ['/', '/services/oven.html'])
  const guide = pages.find((page) => page.id === 'page-g')
  assert.equal(pageData(view, guide, pages).about.path, '/services/oven-2/')
  assert.equal(pageData(view, guide, pages.filter((page) => page.id !== 'service-a')).about, null)
})

test('a large page HQ added is still read from the repo', () => {
  const entry = (name, text) => { const head = Buffer.alloc(512); head.write(`o-r/${name}`); head.write(Buffer.byteLength(text).toString(8).padStart(11, '0'), 124); head.write('0', 156); return Buffer.concat([head, Buffer.from(text), Buffer.alloc((512 - Buffer.byteLength(text) % 512) % 512)]) }
  const big = 'x'.repeat(450_000)
  const { files } = unpack(gzipSync(Buffer.concat([entry('public/a/index.html', `<meta name="hq-page" content="service">${big}`), entry('b/index.html', big), Buffer.alloc(1024)])))
  assert.deepEqual(Object.keys(files), ['public/a/index.html'])
})

test('a new page has the website’s own header and footer, and is listed on the home page and for Google', async () => {
  const view = plan()
  const pages = newPages(view, ['/', '/services/oven.html'])
  const made = readPages(planState(view, pages).ready.map((page) => pageData(view, page)))
  const shell = await readShell(home, 'https://bob.example', files, async () => '')
  const now = { ...files, ...buildChanges(files, { made, shell, proof: { brand: 'Bob', site: 's1', reviews: [], place: null, projects: [], photos: {}, facts: {}, sitePages: ['/', '/services/oven.html'] } }) }
  const page = now['services/washer/index.html']
  assert.match(page, /<body class="dark">/)
  assert.match(page, /href="\/services\/oven\.html"/)
  assert.match(page, /href="\/#quote"/)
  assert.match(page, /href="\/style\.css"/)
  assert.match(page, /rel="canonical" href="https:\/\/bob\.example\/services\/washer\/"/)
  assert.doesNotMatch(page, /<b>washers/)
  assert.match(now['sitemap.xml'], /https:\/\/bob\.example\/services\/washer\//)
  assert.match(now['index.html'], /href="\/services\/washer\/"/)
  assert.equal(now['style.css'], 'a{}')
  assert.equal(madePages(now).length, 3)
  assert.deepEqual(findProof(now, ['/']).reviews, [])
  assert.throws(() => addPages(now, [], made, shell), /already has a page/)
})

test('brand facts on a live website come back the same', () => {
  const facts = { different: 'Bob <Jones>', years: '12' }
  const now = { ...files, ...buildChanges(files, { proof: { brand: 'Bob', site: 's1', reviews: [], place: null, projects: [], photos: {}, facts, sitePages: ['/'] } }) }
  const found = findProof(now, ['/']).facts
  assert.equal(found.different, facts.different)
  assert.doesNotMatch(now['index.html'], /<Jones>/)
})

test('page addresses from the browser are checked', () => {
  const ok = { path: '/services/a/', kind: 'service', heading: 'A', intro: 'B' }
  assert.equal(readPages([ok]).length, 1)
  for (const bad of [{ path: '/../x/' }, { path: '/a' }, { kind: 'home' }, { intro: '' }]) assert.throws(() => readPages([{ ...ok, ...bad }]))
  assert.throws(() => readPages([ok, ok]))
  assert.equal(readPages([{ ...ok, about: { label: 'x', path: '//evil.example' } }])[0].about, null)
})
