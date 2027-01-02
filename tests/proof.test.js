import test from 'node:test'
import assert from 'node:assert/strict'
import { applyProof, findProof } from '../netlify/lib/siteProof.js'
import { buildChanges } from '../netlify/lib/siteRepo.js'
import { placeReviews } from '../netlify/lib/serp.js'
import { autoLook, draftProof, LOOKS, proofProblem, readProof, reviewBlock, workBlock } from '../src/lib/proof.js'
import { generatedPages, generatedSiteFiles, newDraft } from '../src/lib/siteGenerator.js'

const png = 'data:image/png;base64,iVBORw0KGgo='
const before = `hq-photo:${'a'.repeat(64)}`
const after = `hq-photo:${'b'.repeat(64)}`
const photos = { [before]: png, [after]: `${png.slice(0, -1)}A` }
const job = (pages) => ({ id: 'job-1', title: 'Kitchen </section>', before, after, beforeText: 'Open wall <b>', afterText: 'New "cabinets"', text: '', by: 'Partner Co', look: '', pages })
const reviews = [{ id: 'r1', name: 'Ann', text: "Great {job} `here` $1 \\ it's", stars: 5, date: 'a week ago', link: 'https://www.google.com/maps/reviews/x', of: 'Partner Co' }]
const place = { title: 'Partner Co', rating: 4.9, count: 12, at: 'Jan 1, 2027', url: 'https://search.google.com/local/reviews?placeid=1' }
const make = (pages) => ({ brand: "Bob's Repair", site: 'site-1', reviews, place, projects: [job(pages)], photos })

const sites = {
  'plain pages': [{ 'index.html': '<html><head></head><body><main><h1>Home</h1></main><footer>f</footer></body></html>', 'services/a.html': '<html><head></head><body><h1>A</h1><footer>f</footer></body></html>' }, ['/', '/services/a.html']],
  'React app with one file for all services': [{ 'index.html': '<html><head></head><body><div id="root"></div></body></html>', 'src/App.jsx': 'import Start from "./views/Start"\nexport default () => <Routes><Route path="/" element={<Start />} /></Routes>', 'src/views/Start.jsx': 'export default function Start() { return <><h1>Hi</h1><Footer /></> }' }, ['/', '/services/a', '/services/b']],
  'Next.js': [{ 'app/layout.tsx': 'export default function L({ children }) { return <html><body>{children}</body></html> }', 'app/page.tsx': 'export default function P() { return <main>Hi</main> }', 'app/services/[slug]/page.tsx': 'export default function P() { return <main>S</main> }' }, ['/', '/services/a']],
  'pages made by a script': [{ 'make.mjs': 'export const page = (x) => `<html><body>${x}<footer>f</footer></body></html>`' }, ['/', '/services/a']],
}
for (const [name, [files, pages]] of Object.entries(sites)) {
  test(`jobs and reviews go on a live website and come back the same: ${name}`, () => {
    const spots = findProof(files, pages).spots
    assert.equal(spots.length, pages.length)
    const now = { ...files, ...buildChanges(files, { proof: { ...make(['/', spots.at(-1)]), sitePages: pages } }) }
    const found = findProof(now, pages)
    assert.deepEqual(found.reviews, reviews)
    assert.deepEqual(found.place, place)
    assert.equal(found.site, 'site-1')
    const { pages: on, before: one, after: two, ...rest } = found.projects[0]
    const { pages: _on, before: _one, after: _two, ...sent } = job([])
    assert.deepEqual(rest, sent)
    assert.deepEqual([...on].sort(), ['/', spots.at(-1)])
    assert.match(one, /^\/images\/hq-[a-f0-9]{16}\.png$/)
    assert.notEqual(one, two)
    // Saving the same again changes nothing, and removing everything leaves nothing behind to read.
    const same = applyProof(now, [], { ...make([]), projects: found.projects }, pages)
    assert.ok(Object.keys(same).every((file) => /hq-proof\.js$/.test(file)))
    const empty = findProof({ ...now, ...applyProof(now, [], { ...make([]), reviews: [], place: null, projects: [] }, pages) }, pages)
    assert.deepEqual([empty.reviews, empty.projects, empty.place], [[], [], null])
  })
}

test('a website with no clear place for a block is told so', () => {
  const files = { 'src/data.js': 'export const a = "words"' }
  assert.deepEqual(findProof(files, ['/']).spots, [])
  assert.throws(() => applyProof(files, [], make(['/']), ['/']), /could not find where/)
})

test('a job shows both photos with labels and the brand, in three ways', () => {
  for (const look of Object.keys(LOOKS)) {
    const html = workBlock([{ ...job(['/']), look }], { brand: 'Bob & Co' })
    assert.equal(html.match(/class="hq-mark">Bob &#38; Co</g).length, 2)
    assert.match(html, />Before<\/span>/)
    assert.match(html, />After<\/span>/)
    assert.doesNotMatch(html, /<b>"|Kitchen <\/section>/)
  }
  assert.ok(new Set(['a', 'b', 'c', 'd', 'e', 'f'].map((id) => autoLook(id, true))).size > 1)
  assert.equal(autoLook('a', false), 'pair')
})

test('a partner’s review says whose it is, and bad links are dropped', () => {
  assert.match(reviewBlock(reviews, place, { brand: 'Bob' }), /Google review for Partner Co/)
  assert.doesNotMatch(reviewBlock(reviews, place, { brand: 'Partner Co.' }), /for Partner Co/)
  const read = readProof({ reviews: [{ ...reviews[0], link: 'javascript:alert(1)' }], place: { ...place, url: 'https://evil.example/' }, projects: [{ ...job(['/']), before: 'https://x.example/a.png' }] })
  assert.deepEqual([read.reviews[0].link, read.place.url, read.projects[0].before], ['', '', ''])
  assert.match(proofProblem(read), /both photos|before and an after/)
  assert.throws(() => readProof({ reviews: [{ id: '"><script>' }], projects: [] }))
})

test('a new website shows jobs on the ticked pages and keeps what older drafts had', () => {
  const draft = newDraft({ name: 'Dayton Concrete', city: 'Dayton', state: 'OH', keyword: 'Concrete repair', domain: 'mine.example' }, undefined, 'draft-1')
  const old = { ...draft, project: { title: 'Patio', caption: 'Done in a day', before: png, after: png }, testimonial: { quote: 'Good work', credit: 'Ann', source: 'g.page/r/x' } }
  assert.equal(draftProof(old).projects[0].title, 'Patio')
  const files = generatedSiteFiles(old)
  assert.match(files['index.html'], /data-job="first"/)
  assert.match(files['index.html'], /Good work[\s\S]*https:\/\/g\.page\/r\/x/)
  assert.ok(Object.entries(files).every(([file, html]) => file === 'index.html' || !/data-job|Good work/.test(html)))
  const service = generatedPages(draft).find((page) => page.group === 'service')
  const shared = generatedSiteFiles({ ...draft, projects: [{ ...job([service.id]), before: png, after: png }] })
  assert.deepEqual(Object.keys(shared).filter((file) => /data-job/.test(shared[file])), [`${service.path.slice(1)}index.html`])
  // A job typed into the page's own Project section looks the same.
  const own = generatedSiteFiles({ ...draft, pageContent: { [service.id]: { project: { title: 'Driveway', caption: '', before: png, after: png, look: 'flip' } } } })
  assert.match(own[`${service.path.slice(1)}index.html`], /hq-flip[\s\S]*Driveway/)
})

test('Google reviews without words are left out', async (t) => {
  const real = globalThis.fetch
  t.after(() => { globalThis.fetch = real })
  globalThis.fetch = async () => Response.json({ place_info: { title: 'Partner Co', rating: 4.9, reviews: 12 }, reviews: [
    { review_id: 'Ab_1=', rating: 5, date: 'a week ago', snippet: 'Great', link: 'https://www.google.com/maps/reviews/x', user: { name: 'Ann' } },
    { review_id: 'Ab_2', rating: 5, user: { name: 'No words' } },
  ] })
  const read = await placeReviews('key', '0x1:0x2')
  assert.deepEqual(read.reviews.map(({ id, name }) => [id, name]), [['Ab_1', 'Ann']])
  assert.equal(read.place.count, 12)
})
