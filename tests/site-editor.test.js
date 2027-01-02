import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import { gzipSync } from 'node:zlib'
import editor from '../netlify/functions/site-editor.js'
import auth from '../netlify/functions/auth.js'
import { readFieldRequest, writeCityFields } from '../netlify/lib/cityCopy.js'
import { publishCookie, publishToken, sessionCookie } from '../netlify/lib/session.js'
import { addCity, findCities } from '../netlify/lib/siteCities.js'
import { addCityPages, findPageCities } from '../netlify/lib/siteCityPages.js'
import { countWords, findPhones, replacePhone, replaceWords } from '../netlify/lib/siteDetails.js'
import { findPhoto } from '../netlify/lib/siteImages.js'
import { useStore } from '../netlify/lib/siteStore.js'
import { findColors, replaceColors } from '../netlify/lib/siteStyle.js'
import { buildChanges, unpack } from '../netlify/lib/siteRepo.js'
import { findNap } from '../netlify/lib/siteNap.js'
import { generatedSiteFiles, newDraft } from '../src/lib/siteGenerator.js'
import { applyEdits, readPage, readSources } from '../netlify/lib/siteSource.js'
import { cityProblems, citySwaps, editProblem, framePage, inSection, servicePages, shown, unwritten } from '../src/lib/siteEditor.js'

const site = 'https://hq.example'
const siteId = 'rec00000000000001'
const user = { id: 1, login: 'boss' }
const cityFile = 'src/data/cities.ts'
const files = {
  'src/Page.tsx': `import x from 'some words'
export const Page = ({ city }) => <main className="big bold text"><h1>Repair in {city.name}</h1><p>Call us any time, day or night.</p><p>{city.note}</p></main>`,
  [cityFile]: `export interface City { slug: string }
export const cities: City[] = [
  {
    slug: 'visalia-ca', name: 'Visalia', state: 'CA', phone: '(559) 555-0100', tel: '+15595550100', live: true, lat: 36.3,
    ready: { roadside: true },
    note: 'Older homes near Main Street.', areas: ['Downtown Visalia'], top: 'water-heater',
  },
  { slug: 'fresno-ca', name: 'Fresno', state: 'CA', phone: '(559) 555-0101', tel: '+15595550101', live: true, lat: 36.7, ready: { roadside: false }, note: 'Hot.', areas: [], top: 'water-heater' },
]
`,
}
const html = '<!doctype html><html><head><title>Repair in Visalia | Brand</title><link rel="stylesheet" crossorigin href="/a.css"><script>alert(1)</script></head><body><h1>Repair in <!-- -->Visalia</h1><p>Call us any time, day or night.</p><p>Older homes near Main Street.</p><a href="/fresno-ca/">Fresno</a></body></html>'

function archive(contents) {
  const block = (name, body, type = '0') => {
    const head = Buffer.alloc(512)
    head.write(name, 0)
    head.write(body.length.toString(8).padStart(11, '0'), 124)
    head.write(type, 156)
    return Buffer.concat([head, body, Buffer.alloc((512 - body.length % 512) % 512)])
  }
  return gzipSync(Buffer.concat([block('pax', Buffer.from('52 comment=abc123\n'), 'g'), ...Object.entries(contents).map(([name, text]) => block(`site-main/${name}`, Buffer.from(text))), Buffer.alloc(1024)]))
}

let github
let record
beforeEach(() => {
  Object.assign(process.env, { GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 'shh', ADMIN_GITHUB_USERS: '1', SESSION_SECRET: 'x'.repeat(32), AIRTABLE_TOKEN: 't', AIRTABLE_BASE_ID: 'b' })
  delete process.env.ANTHROPIC_API_KEY
  github = { writes: [], push: true, message: 'Edit 1 text\n\nSaved from HQ', scope: 'public_repo', id: 1 }
  record = { 'Site Name': 'Test', 'GitHub Repo': 'Owner/site', 'Netlify URL': 'https://site.example' }
  globalThis.fetch = async (to, options = {}) => {
    const url = new URL(String(to))
    if (url.host === 'api.airtable.com') return Response.json({ records: [{ id: siteId, fields: record }] })
    if (url.host === 'codeload.github.com') return new Response(archive(files))
    if (url.host === 'site.example') return url.pathname === '/sitemap.xml' ? new Response('<loc>https://old.example/visalia-ca/</loc><loc>https://old.example/a.pdf</loc>') : new Response(html)
    if (url.pathname.includes('access_token')) return Response.json({ access_token: 'tok', scope: github.scope })
    if (url.pathname === '/user') return Response.json({ id: github.id, login: 'boss' })
    const path = url.pathname.replace('/repos/Owner/site', '')
    if (options.body) { github.writes.push([path, JSON.parse(options.body)]); return Response.json({ sha: 'new' }) }
    if (!path) return Response.json({ default_branch: 'main', permissions: { push: github.push } })
    if (path.startsWith('/git/ref/')) return Response.json({ object: { sha: 'head' } })
    if (path.startsWith('/contents/')) return Response.json({ content: Buffer.from(files[path.slice(10)]).toString('base64') })
    return Response.json({ tree: { sha: `tree-${path.split('/').at(-1)}` }, message: github.message, parents: [{ sha: 'before' }] })
  }
})

const cookies = (publish) => [sessionCookie(user), publish && publishCookie('tok', user)].filter(Boolean).map((value) => value.split(';')[0]).join('; ')
const get = (path = '/', cookie = cookies()) => editor(new Request(`${site}/api/site-editor?${new URLSearchParams({ site: siteId, path })}`, { headers: { cookie } }))
const post = (body, { cookie = cookies(true), origin = site } = {}) => editor(new Request(`${site}/api/site-editor`, { method: 'POST', headers: { cookie, origin }, body: JSON.stringify({ site: siteId, ...body }) }))
const open = () => readPage(readSources(files), html, '/visalia-ca/', { base: 'https://site.example/visalia-ca/' })
const field = (text) => open().fields.find((item) => item.text === text)
const change = (text, value) => ({ places: field(text).places, was: text, value })
const newCity = () => ({ name: 'Tulare', state: 'ca', phone: '559-555-0199', values: { lat: '36.2', note: 'Farm roads and newer streets.', 'areas.0': 'Del Lago' }, confirmed: ['ready.roadside'] })

test('words on a live page are matched to the source that holds them', () => {
  const page = open()
  assert.deepEqual(page.fields.map((item) => [item.text, item.kind, item.fills]), [
    ['Repair in {city.name}', 'heading', ['Visalia']],
    ['Call us any time, day or night.', 'text', []],
    ['Older homes near Main Street.', 'text', []],
  ])
  assert.doesNotMatch(page.html, /alert\(1\)|crossorigin/)
  assert.match(page.html, /<base href="https:\/\/site\.example\/visalia-ca\/">/)
})

test('an edit changes only those words and keeps the file working', () => {
  const after = applyEdits(files, [change('Call us any time, day or night.', 'Call us today, it\'s "easy" & quick.')])
  assert.deepEqual(Object.keys(after), ['src/Page.tsx'])
  assert.equal(after['src/Page.tsx'], files['src/Page.tsx'].replace('Call us any time, day or night.', 'Call us today, it\'s “easy” &amp; quick.'))
  const note = applyEdits(files, [change('Older homes near Main Street.', "It's older here.")])
  assert.match(note[cityFile], /note: 'It\\'s older here\.'/)
})

test('unsafe, empty and out of date edits are refused', () => {
  for (const value of ['', '  ', '<b>hi</b>', 'a \\ b', 'Hi {city.name}']) assert.throws(() => applyEdits(files, [change('Call us any time, day or night.', value)]))
  assert.throws(() => applyEdits(files, [{ places: [{ file: 'src/Page.tsx', start: 5 }], was: 'Gone words here', value: 'New' }]), /changed since you opened it/)
})

test('filled-in parts stay and repeated words change together', () => {
  const source = { 't.js': 'const a = (c) => `<h2>Help in ${c.name} today</h2><p>Talk to us now</p>`; const b = () => `<p>Talk to us now</p>`' }
  const page = readPage(readSources(source), '<h2>Help in Fresno today</h2><p>Talk to us now</p>', '/', { base: 'https://x/' })
  const [heading, talk] = page.fields
  assert.deepEqual([heading.text, heading.fills], ['Help in ${c.name} today', ['Fresno']])
  assert.equal(shown('${c.name} help', heading), 'Fresno help')
  assert.equal(talk.places.length, 2)
  const after = applyEdits(source, [{ places: heading.places, was: heading.text, value: 'Need help in ${c.name}?' }, { places: talk.places, was: talk.text, value: 'Call now' }])
  assert.equal(after['t.js'], 'const a = (c) => `<h2>Need help in ${c.name}?</h2><p>Call now</p>`; const b = () => `<p>Call now</p>`')
  assert.throws(() => applyEdits(source, [{ places: heading.places, was: heading.text, value: 'Need help?' }]), /braces/)
  assert.match(editProblem({ was: heading.text, value: 'Need help?' }), /Keep \$\{c\.name\}/)
})

test('a hand-written page edits the exact place, even when words repeat', () => {
  const source = { 'index.html': '<title>Home page</title><p>Learn more</p><p>Learn more</p>' }
  const page = readPage(readSources(source), source['index.html'], '/', { base: 'https://x/', file: 'index.html' })
  const second = page.fields.at(-1)
  assert.equal(page.fields.length, 3)
  assert.equal(applyEdits(source, [{ places: second.places, was: second.text, value: 'See prices' }])['index.html'], '<title>Home page</title><p>Learn more</p><p>See prices</p>')
})

test('a new city copies the fullest city with every value replaced', () => {
  const cities = findCities(files)
  assert.deepEqual([cities.file, cities.model.slug, cities.cities.length], [cityFile, 'visalia-ca', 2])
  const after = addCity(files[cityFile], cityFile, newCity())
  const added = after.slice(after.indexOf("slug: 'tulare-ca'"))
  for (const part of ["name: 'Tulare'", "phone: '(559) 555-0199'", "tel: '+15595550199'", 'lat: 36.2', 'roadside: true', "areas: ['Del Lago']", "top: 'water-heater'"]) assert.ok(added.includes(part), part)
  assert.doesNotMatch(added, /Visalia/)
  assert.equal(findCities({ [cityFile]: after }).cities.length, 3)
  assert.match(addCity(files[cityFile], cityFile, { ...newCity(), confirmed: [] }), /tulare-ca[\s\S]*roadside: false/)
})

test('an unfinished, copied or repeated city is refused', () => {
  const city = newCity()
  for (const bad of [{ ...city, phone: '12' }, { ...city, state: 'Cal' }, { ...city, name: 'Fresno' }, { ...city, values: { ...city.values, note: '' } },
    { ...city, values: { ...city.values, lat: '1; alert()' } }, { ...city, values: { ...city.values, note: 'Older homes near Main Street.' } }]) assert.throws(() => addCity(files[cityFile], cityFile, bad))
})

test('the city form lists what is left and previews with the new names', () => {
  const cities = findCities(files)
  const city = { ...newCity(), state: 'CA', facts: [{ text: 'x', ok: false }], phone: '' }
  assert.deepEqual(cityProblems(cities, city), ['add its phone number', 'check 1 fact'])
  assert.equal(unwritten(cities, { ...city, values: {} }).length, 3)
  assert.equal(citySwaps(cities, { ...city, phone: '1' }).reduce((text, [from, to]) => text.split(from).join(to), 'Downtown Visalia in Visalia, CA'), 'Del Lago in Tulare, CA')
})

test('data that Airtable rewrites on every build is left out', () => {
  const read = unpack(archive({ 'scripts/sync-airtable.ts': '1', 'data/a.json': '{}', 'src/a.ts': '1' }))
  assert.deepEqual(Object.keys(read.files), ['src/a.ts'])
  assert.equal(read.commit, 'abc123')
})

test('only the editor script runs in the preview', () => {
  const page = framePage('<html><head></head><body></body></html>')
  const nonce = /nonce-([\w-]+)/.exec(page)[1]
  assert.ok(page.includes(`<script nonce="${nonce}">`))
  assert.ok(page.indexOf('Content-Security-Policy') < page.indexOf('<script'))
})

test('the editor opens a page only for someone signed in', async () => {
  assert.equal((await get('/', '')).status, 401)
  const page = await (await get()).json()
  assert.deepEqual(page.pages, ['/', '/visalia-ca/', '/fresno-ca/'])
  assert.equal(page.connected, false)
  assert.equal((await (await get('/', cookies(true))).json()).connected, true)
  for (const path of ['//evil.example/', 'https://evil.example/', '/\\evil.example']) assert.equal((await get(path)).status, 422)
})

test('a website without a repo or address says what to add', async () => {
  record = { 'Site Name': 'Test', 'Netlify URL': 'https://site.example' }
  assert.match((await (await get()).json()).error, /GitHub repo in Site details/)
  record = { 'GitHub Repo': 'Owner/site' }
  assert.match((await (await get()).json()).error, /web address in Site details/)
})

test('publishing makes one commit that never overwrites other work', async () => {
  const edits = [change('Older homes near Main Street.', 'Older homes and wide streets.')]
  const res = await post({ action: 'publish', edits, city: newCity() })
  assert.equal(res.status, 200, JSON.stringify(await res.clone().json()))
  const [[, tree], [, commit], [ref, move]] = github.writes
  assert.deepEqual(tree.tree.map((item) => item.path), [cityFile])
  assert.match(tree.tree[0].content, /wide streets[\s\S]*tulare-ca/)
  assert.deepEqual(commit.parents, ['head'])
  assert.equal(ref, '/git/refs/heads/main')
  assert.deepEqual(move, { sha: 'new', force: false })
})

test('nothing is published without permission, from another site, or with a bad edit', async () => {
  const edits = [change('Call us any time, day or night.', 'Call us today.')]
  const none = await post({ action: 'publish', edits }, { cookie: cookies() })
  assert.deepEqual([none.status, (await none.json()).reconnect], [403, true])
  assert.equal((await post({ action: 'publish', edits }, { origin: 'https://evil.example' })).status, 403)
  assert.equal((await post({ action: 'publish', edits: [{ ...edits[0], value: '<script>' }] })).status, 422)
  assert.equal((await post({ action: 'publish', edits: [] })).status, 422)
  github.push = false
  assert.match((await (await post({ action: 'publish', edits })).json()).error, /cannot change this site/)
  assert.equal(github.writes.length, 0)
})

test('undo restores the version before HQ\'s last publish, and nothing else', async () => {
  assert.equal((await post({ action: 'undo' })).status, 200)
  assert.equal(github.writes[0][1].tree, 'tree-before')
  github.writes = []
  github.message = 'Someone else\'s work'
  assert.equal((await post({ action: 'undo' })).status, 422)
  assert.equal(github.writes.length, 0)
})

test('connecting GitHub keeps the permission encrypted and tied to the same account', async () => {
  const go = (path, cookie) => auth(new Request(site + path, { headers: { cookie } }))
  assert.equal((await go(`/api/auth/publish?site=${siteId}`, '')).headers.get('location'), '/')
  const connect = async () => {
    const start = await go(`/api/auth/publish?site=${siteId}`, cookies())
    const to = new URL(start.headers.get('location'))
    assert.equal(to.searchParams.get('scope'), 'public_repo')
    const state = to.searchParams.get('state')
    return go(`/api/auth/callback?code=c&state=${state}`, `${cookies()}; __Host-hq_state=${state}`)
  }
  const done = await connect()
  assert.equal(done.headers.get('location'), `/websites/${siteId}/edit?github=connected`)
  const saved = done.headers.getSetCookie().find((value) => value.startsWith('__Host-hq_publish='))
  assert.match(saved, /HttpOnly; Secure/)
  assert.doesNotMatch(saved, /tok\b/)
  const request = (cookie) => new Request(site, { headers: { cookie } })
  assert.equal(publishToken(request(`${cookies()}; ${saved.split(';')[0]}`)), 'tok')
  assert.equal(publishToken(request(saved.split(';')[0])), '')
  github.id = 2
  assert.match((await connect()).headers.get('location'), /github=failed/)
  Object.assign(github, { id: 1, scope: '' })
  assert.match((await connect()).headers.get('location'), /github=failed/)
})

test('the writer must return every item it was asked for', async () => {
  const request = readFieldRequest({ site: 'Test', city: 'Tulare', state: 'CA', areas: '', notes: '', from: 'Visalia', items: [{ id: 'note', text: 'Old' }], decided: [] })
  const reply = (items) => ({ messages: { create: async () => ({ stop_reason: 'end_turn', content: [{ type: 'text', text: JSON.stringify({ items, facts: ['Farms'] }) }] }) } })
  assert.deepEqual(await writeCityFields(request, { client: reply([{ id: 'note', text: ' New ' }]) }), { items: [{ id: 'note', text: 'New' }], facts: ['Farms'] })
  await assert.rejects(writeCityFields(request, { client: reply([]) }), /unfinished/)
  assert.throws(() => readFieldRequest({ ...request, items: [] }))
  assert.equal((await post({ action: 'write', ...request })).status, 503)
})

const plainSite = {
  'index.html': `<!doctype html><html><head><title>Drywall in Dallas-Fort Worth</title><meta name="description" content="Drywall help across Dallas-Fort Worth."><link rel="canonical" href="https://walls.example/"><link rel="stylesheet" href="css/a.css"></head><body><h1>Walls fixed in Dallas-Fort Worth</h1><p>Serving Dallas-Fort Worth</p><a href="services/repair.html">Repair</a><a href="contact.html">Contact</a><a href="tel:+18175550100">(817) 555-0100</a><div><h3>Dallas-Fort Worth</h3><ul><li>Dallas</li><li>Plano</li><li>Frisco</li></ul></div><footer><p>Wall Co</p></footer></body></html>`,
  'services/repair.html': '<!doctype html><html><head><title>Repair in Dallas-Fort Worth</title></head><body><h1>Repair</h1><img src="../images/a.png" alt="Wall Co crew"><a href="../index.html#top">Home</a></body></html>',
  'contact.html': '<!doctype html><html><head><title>Contact</title></head><body><h1>Contact Wall Co</h1></body></html>',
  'js/main.js': "import a from './Wall Co/a.js'\nconst name = 'Wall Co'\n",
}

test('a business name changes everywhere people read it, and nowhere in the code', () => {
  const next = replaceWords(plainSite, { from: 'Wall Co', to: "Joe's <b>Walls".replace('<b>', '') })
  assert.match(next['js/main.js'], /'\.\/Wall Co\/a\.js'\nconst name = 'Joe’s Walls'/)
  assert.match(next['services/repair.html'], /alt="Joe’s Walls crew"/)
  assert.equal(countWords(plainSite, 'Wall Co'), 4)
  for (const change of [{ from: 'a', to: 'Name' }, { from: 'main', to: 'Name' }, { from: 'Wall Co', to: '${x}' }, { from: 'Not here', to: 'Name' }]) assert.throws(() => replaceWords(plainSite, change))
})

test('a phone number changes in every format, and only for its own city', () => {
  assert.deepEqual(findPhones(plainSite).map((phone) => phone.shown), ['(817) 555-0100'])
  const page = replacePhone(plainSite, { from: '8175550100', to: '212-555-0123' })['index.html']
  assert.match(page, /tel:\+12125550123">\(212\) 555-0123/)
  const list = replacePhone(files, { from: '5595550100', to: '2125550123', city: 'visalia-ca' })[cityFile]
  assert.match(list, /'\(212\) 555-0123', tel: '\+12125550123'/)
  assert.match(list, /\(559\) 555-0101/)
  assert.throws(() => replacePhone(files, { from: '5595550101', to: '2125550123', city: 'visalia-ca' }), /could not find/)
  assert.throws(() => replacePhone(files, { from: '5595550100', to: '123', city: 'visalia-ca' }), /10-digit/)
})

test('a plain HTML site gets a city by copying its own pages', () => {
  const found = findPageCities(plainSite)
  assert.deepEqual(found.pages, ['index.html', 'services/repair.html'])
  const values = Object.fromEntries(found.fields.map((field) => [field.id, `${field.label} for Waco`]))
  const city = { name: 'Waco', state: 'tx', phone: '254-555-0123', areas: 'Hewitt, Robinson', values }
  const made = addCityPages(plainSite, city)
  const page = made['waco-tx/index.html']
  for (const part of ['<title>Title for Waco', 'href="https://walls.example/waco-tx/"', 'href="/css/a.css"', 'href="/waco-tx/services/repair.html"', 'href="/contact.html"', 'tel:+12545550123', '<h3>Waco</h3><ul><li>Hewitt</li><li>Robinson</li></ul>']) assert.ok(page.includes(part), part)
  assert.doesNotMatch(page, /Dallas|Plano|817/)
  assert.match(made['waco-tx/services/repair.html'], /src="\/images\/a\.png"[\s\S]*href="\/waco-tx\/index\.html#top"/)
  assert.match(made['index.html'], /Cities we serve: <a href="\/waco-tx\/"/)
  const after = { ...plainSite, ...made }
  assert.deepEqual(findPageCities(after).cities, [{ slug: 'waco-tx', name: 'Waco, TX' }])
  assert.throws(() => addCityPages(after, city), /already/)
  assert.throws(() => addCityPages(plainSite, { ...city, values: {} }), /empty/)
  // The city copies follow a rename made in the same publish.
  assert.match(buildChanges(plainSite, { city, words: [{ from: 'Wall Co', to: 'New Walls' }] })['waco-tx/services/repair.html'], /New Walls crew/)
})

test('a site with only a template city offers it as the starting point', () => {
  const file = 'src/data/cities.json'
  const source = JSON.stringify({ preview: '/locations/sample-st/', cities: [{ slug: 'sample-st', name: 'Sample', state: 'ST', template: true, intro: 'Words about Sample and its streets.' }] }, null, 2)
  const found = findCities({ [file]: source })
  assert.deepEqual([found.cities, found.preview], [[], '/locations/sample-st/'])
  const [, city] = JSON.parse(addCity(source, file, { name: 'Boise', state: 'ID', phone: '', values: { intro: 'Boise words.' } })).cities
  assert.deepEqual([city.slug, city.template, city.intro], ['boise-id', false, 'Boise words.'])
})

test('an edit on a hand-written page leaves the same words of other cities alone', () => {
  const same = { 'index.html': '<body><p>Call our team today.</p></body>', 'js/fill.js': "fill('Call our team today.')", 'cities.json': JSON.stringify([{ slug: 'waco-tx', name: 'Waco', note: 'Call our team today.' }]) }
  const places = (path) => readPage(readSources(same), same['index.html'], path, { base: 'https://a.example', file: 'index.html' }).fields[0].places.map((place) => place.file)
  assert.deepEqual(places('/'), ['index.html', 'js/fill.js'])
  assert.ok(places('/waco-tx/').includes('cities.json'))
})

const look = {
  'index.html': '<!doctype html><html><head><title>Acme Repair shop</title><style>:root{--accent:#AABBCC}p{color:#abc}</style></head><body><header><img src="/images/logo.png" alt="Acme"><a class="btn" href="tel:+15595550100">Call us today</a><details><summary>Our services</summary><a href="/drains/">Drain cleaning</a></details></header><main><h1>Repair done right</h1><img src="images/job.jpg" alt="Job"><img src="https://cdn.example/a.jpg?w=1&amp;h=2"><img src="https://else.example/x.jpg?gone"><section><h2>Common questions</h2><h3>How long is it?</h3><p>About one day of work.</p></section><blockquote>They did a great job.</blockquote><a href="#facade">Our facade work</a></main></body></html>',
}
const css = { 'css/site.css': ':root{--brand: 210 50% 40%;--ink:#123456}a{background:rgba(18, 52, 86, .5)}b{color:#123456}' }

test('texts are sorted into the same sections as the builder', () => {
  const page = readPage(readSources(look), look['index.html'], '/', { base: 'https://site.example/', file: 'index.html' })
  const zone = (text) => page.fields.find((item) => item.text === text).zone
  assert.deepEqual(['Call us today', 'How long is it?', 'About one day of work.', 'They did a great job.', 'Repair done right', 'Our services', 'Drain cleaning'].map(zone), ['calls', 'faq', 'faq', 'proof', '', '', ''])
  const open = (section) => page.fields.filter((item) => inSection(item, section)).length
  assert.deepEqual([open('faq'), open('proof'), open('calls'), open('search')], [3, 1, 1, 1])
  assert.equal(open('homepage'), page.fields.length - 1)
  assert.deepEqual(servicePages(['/', '/about/', '/drain-cleaning/', '/fresno-ca/', '/fresno-ca/drains/'], { cities: [{ slug: 'fresno-ca' }] }), ['/drain-cleaning/'])
  assert.deepEqual(servicePages(['/', '/services/', '/services/drains/', '/blog/a/'], null), ['/services/drains/'])
})

test('a color changes in every form it is written in, and two can trade places', () => {
  const found = findColors({ ...css, ...look })
  assert.equal(found.find((item) => item.hex === '#123456').name, 'Ink')
  assert.ok(found.some((item) => item.name === 'Brand'))
  assert.ok(!found.some((item) => item.hex === '#facade'))
  const brand = found.find((item) => item.name === 'Brand').hex
  const next = buildChanges(look, { colors: [{ from: '#123456', to: brand }, { from: brand, to: '#123456' }, { from: '#aabbcc', to: '#000000' }] }, { styles: css })
  assert.equal(next['css/site.css'], ':root{--brand: 210 65.4% 20.4%;--ink:#336699}a{background:rgba(51, 102, 153, .5)}b{color:#336699}')
  assert.match(next['index.html'], /--accent:#000000\}p\{color:#000000/)
  assert.throws(() => buildChanges(look, { colors: [{ from: '#fedcba', to: '#000000' }] }, { styles: css }), /could not find the color/)
})

test('a photo is replaced in its own file, or by address when the site only links to it', () => {
  const images = ['images/logo.png', 'images/job.jpg', 'src/assets/hero.webp']
  const where = (src) => findPhoto(src, 'https://site.example/', { files: look, images })
  assert.deepEqual([where('images/job.jpg'), where('/assets/hero-B2x9Kq1z.webp'), where('/nothing.jpg'), where('data:image/png;base64,aa')], [{ file: 'images/job.jpg' }, { file: 'src/assets/hero.webp' }, null, null])
  const cdn = where('https://cdn.example/a.jpg?w=1&h=2')
  assert.ok(cdn.link)
  const data = `data:image/jpeg;base64,${Buffer.from('new').toString('base64')}`
  const next = buildChanges(look, { photos: [{ file: 'images/job.jpg', data }, { ...cdn, data }] }, { images })
  assert.deepEqual(next['images/job.jpg'], { base64: Buffer.from('new').toString('base64') })
  const added = Object.keys(next).find((file) => file.startsWith('images/hq-'))
  assert.ok(next['index.html'].includes(`src="/${added}"`))
  assert.throws(() => buildChanges(look, { photos: [{ file: 'images/logo.png', data }] }, { images }), /Choose the new photo again/)
  assert.throws(() => buildChanges(look, { photos: [{ file: '../x.jpg', data }] }, { images }), /moved since/)
})

test('a new color and photo go live in the same commit', async () => {
  const png = `data:image/png;base64,${Buffer.from('logo').toString('base64')}`
  files['public/logo.png'] = 'old'
  files['src/index.css'] = ':root{--brand:#112233}'
  useStore(() => ({ async get(key) { return key === 'a'.repeat(64) ? png : null } }))
  try {
    const photos = [{ file: 'public/logo.png', ref: `hq-photo:${'a'.repeat(64)}` }]
    assert.equal((await post({ action: 'publish', photos, colors: [{ from: '#112233', to: 'red' }] })).status, 422)
    assert.equal((await post({ action: 'publish', photos: [{ ...photos[0], ref: 'hq-photo:x' }] })).status, 422)
    assert.equal(github.writes.length, 0)
    assert.equal((await post({ action: 'publish', photos, colors: [{ from: '#112233', to: '#445566' }] })).status, 200)
    const [blob, tree] = github.writes
    assert.deepEqual(blob[1], { content: png.split(',')[1], encoding: 'base64' })
    assert.deepEqual(tree[1].tree.map((item) => [item.path, item.content || item.sha]), [['src/index.css', ':root{--brand:#445566}'], ['public/logo.png', 'new']])
  } finally { delete files['public/logo.png']; delete files['src/index.css'] }
})

test('a new color leaves parts of the page that are named like a color alone', () => {
  const css = '#abcdef, a:hover #fff { color: #abcdef; background: #fff }\n@media (max-width:9px){#abcdef{color:#abcdef}}'
  const { 'a.css': next } = replaceColors({ 'a.css': css }, [{ from: '#abcdef', to: '#112233' }, { from: '#ffffff', to: '#445566' }])
  assert.equal(next, '#abcdef, a:hover #fff { color: #112233; background: #445566 }\n@media (max-width:9px){#abcdef{color:#112233}}')
})

test('the business address goes in every kind of footer and on the Contact page, and can be changed later', () => {
  const nap = { name: 'Bob\'s "A" Team', address: '12 Main St, Suite 4\nDayton, OH 45402', phone: '(937) 555-0142', email: 'team@bob.example' }
  const pages = {
    'index.html': '<!doctype html><html><body><main><blockquote><footer>Ann</footer></blockquote></main><footer><p>Bob</p></footer><script>let a</script></body></html>',
    'contact.html': '<!doctype html><html><body><main><h1>Contact</h1><a href="tel:+19375550142">Call</a></main><footer><p>Bob</p></footer></body></html>',
    'src/Footer.jsx': 'export const Footer = () => <footer className="a"><a href={`tel:${x}`}>Call</a></footer>',
    'src/layout.js': "export const foot = '<footer><p>Bob</p></footer>'\nexport const other = `<footer>${year}</footer>`",
  }
  const next = buildChanges(pages, { nap })
  assert.match(next['index.html'], /<footer>Ann<\/footer>.*<p>Bob<\/p><address data-hq-nap="footer"[^>]*>.*12 Main St, Suite 4<br \/>Dayton, OH 45402.*tel:\+19375550142.*mailto:team@bob\.example.*<\/address><\/footer>/)
  const contact = next['contact.html'].match(/<main>.*<\/main>/)[0]
  assert.match(contact, /data-hq-nap="contact".*12 Main St/)
  assert.equal(contact.match(/tel:/g).length, 1)
  assert.match(next['src/Footer.jsx'], /style=\{\{ fontStyle.*12 Main St.*mailto:/)
  assert.ok(!next['src/Footer.jsx'].includes('data-nap="phone"'))
  assert.match(next['src/layout.js'], /12 Main St/)
  assert.ok(!/Bob's|"A"/.test(Object.values(next).join('')))
  const live = { ...pages, ...next }
  assert.deepEqual(findNap(live, ''), { address: nap.address, email: nap.email, phone: nap.phone, contact: true, ownSocial: [], facebook: '', instagram: '', x: '', linkedin: '', yelp: '' })
  const moved = buildChanges(live, { nap: { ...nap, address: '9 Oak Ave', email: 'new@bob.example' } })
  const text = Object.values({ ...live, ...moved }).join('')
  assert.equal(text.match(/9 Oak Ave/g).length, 5)
  assert.ok(!/12 Main|team@bob/.test(text))
  assert.ok(!Object.values({ ...live, ...buildChanges(live, { nap: { ...nap, address: '' } }) }).join('').includes('12 Main'))
  assert.throws(() => buildChanges(pages, { nap: { ...nap, email: 'nope' } }), /full email/)
})

test('social pages go in the same block, and a link the design has already is changed in place', () => {
  const nap = { name: 'Bob', x: 'x.com/bob', facebook: 'https://www.facebook.com/bob/?ref=share' }
  const site = { 'index.html': '<html><body><footer><a href="https://facebook.com/old">f</a></footer></body></html>', 'src/Foot.jsx': "const links = { fb: 'https://facebook.com/old' }\nexport default () => <footer>{links.fb}</footer>" }
  assert.deepEqual([findNap(site, '').facebook, findNap(site, '').ownSocial], ['https://facebook.com/old', ['facebook']])
  const next = buildChanges(site, { nap })
  assert.match(next['index.html'], /href="https:\/\/www\.facebook\.com\/bob">f<.*data-nap="social"><a href="https:\/\/x\.com\/bob"[^>]*>X<\/a><\/span><\/address>/)
  assert.match(next['src/Foot.jsx'], /fb: 'https:\/\/www\.facebook\.com\/bob'/)
  assert.equal(findNap(next, '').x, 'https://x.com/bob')
  assert.ok(!buildChanges(next, { nap: { ...nap, x: '' } })['index.html'].includes('x.com'))
  assert.deepEqual(buildChanges(next, { nap }), {})
  for (const bad of ['https://x.com/intent/tweet?text=a', 'https://evil.example/x.com/bob', 'javascript:alert(1)', 'https://x.com/"onload="a', 'x.com']) assert.throws(() => buildChanges(site, { nap: { ...nap, x: bad } }), /own X page/, bad)
  const made = Object.fromEntries(Object.entries(generatedSiteFiles({ ...newDraft({ name: 'Dayton Movers', city: 'Dayton', state: 'OH', keyword: 'Moving', phone: '(937) 555-0142', domain: 'https://movers.example' }, 'haul', 'd'), social: { yelp: 'yelp.com/biz/movers', x: 'nonsense' } })).filter(([file]) => file.endsWith('.html')))
  assert.match(made['index.html'], /"sameAs":\["https:\/\/yelp\.com\/biz\/movers"\].*data-nap="social"><a href="https:\/\/yelp/s)
  const moved = buildChanges(made, { nap: { name: 'Dayton Movers', yelp: '', linkedin: 'linkedin.com/company/movers' } })
  assert.match(moved['index.html'], /"sameAs":\["https:\/\/linkedin\.com\/company\/movers"\]/)
  assert.ok(!moved['index.html'].includes('yelp.com'))
})

test('the contact page of a React site gets the address, and a contact form does not', () => {
  const site = { 'src/ContactForm.jsx': 'export default () => <form><input /></form>', 'src/pages/Contact.jsx': 'const A = () => <b>x</b>\nexport default () => <section><h1>Get in touch</h1><p>Phone</p></section>', 'src/Footer.jsx': 'export default () => <footer>x</footer>' }
  const next = buildChanges(site, { nap: { name: 'Bob', address: '9 Oak Ave' } })
  assert.match(next['src/pages/Contact.jsx'], /<p>Phone<\/p><address[^]*9 Oak Ave[^]*<\/address><\/section>$/)
  assert.ok(!next['src/ContactForm.jsx'])
  assert.match(Object.values(buildChanges({ 'a.html': '<html><body><p>x</p></body></html>' }, { nap: { name: 'Bob', address: '9 Oak' } }))[0], /9 Oak.*<\/body>/)
})

test('a site made by HQ changes its own address in place', () => {
  const made = Object.fromEntries(Object.entries(generatedSiteFiles({ ...newDraft({ name: 'Dayton Movers', city: 'Dayton', state: 'OH', keyword: 'Moving', phone: '(937) 555-0142', domain: 'https://movers.example' }, 'haul', 'd'), businessAddress: '1 Elm St\nDayton, OH', showAddress: true, publicEmail: 'a@movers.example' })).filter(([, text]) => typeof text === 'string'))
  const next = { ...made, ...buildChanges(made, { nap: { name: 'Dayton Movers', address: '2 Fir St', phone: '(937) 555-0142', email: 'a@movers.example' } }) }
  assert.equal(next['contact/index.html'].match(/2 Fir St/g).length, 3)
  assert.ok(!Object.values(next).some((text) => text.includes('1 Elm')))
  const told = JSON.parse(next['index.html'].match(/ld\+json">([^]*?)<\/script>/)[1])['@graph'][0]
  assert.equal(told.address, '2 Fir St')
  assert.equal(next['index.html'].match(/data-hq-nap/g).length, 1)
})
