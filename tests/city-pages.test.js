import test from 'node:test'
import assert from 'node:assert/strict'
import { generatedPages, generatedSiteFiles, newDraft, renderGeneratedPage, testAttribution } from '../src/lib/siteGenerator.js'
import { applyCopy, cityIssues, cityPages, copyRequest, isHeldBack, newCity, removeCity, unwrittenPages, updateCity } from '../src/lib/cityPages.js'
import { previewFiles } from '../netlify/lib/sitePreview.js'
import { readCopyRequest, writeCityCopy } from '../netlify/lib/cityCopy.js'
import cityCopy from '../netlify/functions/city-copy.js'
import { sessionCookie } from '../netlify/lib/session.js'

const base = newDraft({
  name: 'Columbia Water Heater Co.', city: 'Columbia', state: 'SC', keyword: 'water heater repair',
  nicheId: 'n', phone: '(803) 555-0142', domain: 'columbia-water-heater.example',
}, 'water-heater', 'draft-1')
const withCity = { ...base, locations: [newCity({ city: 'Lexington', state: 'SC', areas: 'Red Bank' }, 'lex')] }
const copyFor = (draft) => ({
  pages: cityPages(draft, 'lex').map((page, index) => ({ id: page.id, intro: `Lexington intro ${index}`, coverage: `Coverage ${index}`, question: `Question ${index}?`, answer: `Answer ${index}` })),
  facts: ['You serve Red Bank.'],
})
const city = (draft) => draft.locations[0]
const tick = (draft) => updateCity(draft, 'lex', { facts: city(draft).facts.map((fact) => ({ ...fact, ok: true })) })

test('an added city gets its own page for every service, tracked to that city', () => {
  const paths = cityPages(withCity, 'lex').map((page) => page.path)
  assert.deepEqual(paths, ['/lexington-sc/', '/lexington-sc/water-heater-repair/', '/lexington-sc/water-heater-replacement/'])
  const event = testAttribution(withCity, 'lex:service-1', 'quote')
  assert.equal(event.territoryId, 'draft-1:lex')
  assert.equal(event.city, 'Lexington, SC')
})

test('a city stays out of the site until its copy is written, its facts ticked and it is approved', () => {
  const outside = (draft) => !Object.keys(generatedSiteFiles(draft)).some((path) => path.startsWith('lexington'))
    && !Object.values(generatedSiteFiles(draft)).some((file) => file.includes('lexington-sc'))
  assert.ok(outside(withCity))
  assert.ok(outside(updateCity(withCity, 'lex', { approved: true })))
  const written = applyCopy(withCity, 'lex', copyFor(withCity))
  assert.deepEqual(cityIssues(written, city(written)), ['1 fact to check'])
  assert.ok(outside(updateCity(written, 'lex', { approved: true })))
  const approved = updateCity(tick(written), 'lex', { approved: true })
  assert.equal(isHeldBack(approved, city(approved)), false)
  const files = generatedSiteFiles(approved)
  assert.ok(files['lexington-sc/water-heater-repair/index.html'])
  assert.match(files['sitemap.xml'], /lexington-sc\/water-heater-repair\//)
  const added = { ...approved, services: [...approved.services, { id: 'new', title: 'Tankless', text: '' }] }
  assert.ok(outside(added), 'a new service needs its own copy first')
})

test('the private preview still includes cities waiting for approval', () => {
  assert.ok(previewFiles(withCity)['lexington-sc/water-heater-repair/index.html'])
})

test('city pages link to each other and use their own text and FAQ', () => {
  const draft = applyCopy(withCity, 'lex', copyFor(withCity))
  const pages = generatedPages(draft)
  const render = (id) => renderGeneratedPage(draft, pages.find((page) => page.id === id), { pages })
  assert.match(render('lex'), /href="\/lexington-sc\/water-heater-repair\/"/)
  const service = render('lex:service-1')
  assert.match(service, /href="\/lexington-sc\/"/)
  assert.match(service, /Lexington intro 1/)
  assert.match(service, /Question 1\?/)
  assert.doesNotMatch(service, /href="\/columbia-sc\/water-heater-repair\/"/)
  assert.doesNotMatch(service, /Should I repair or replace/)
})

test('text that only swaps the city name cannot be approved', () => {
  const copied = { ...withCity, pageContent: {
    'service-1': { intro: 'Hot water out in Columbia, SC? Call us.' },
    lex: { intro: 'One' }, 'lex:service-1': { intro: 'Hot water out in Lexington, SC? Call us.' }, 'lex:service-2': { intro: 'Two' },
  } }
  assert.match(cityIssues(copied, city(copied)).join(), /same text as another page: Water Heater Repair in Lexington/)
})

test('writing fills gaps, keeps typed text, and asks for a new approval', () => {
  const typed = updateCity({ ...withCity, pageContent: { lex: { intro: 'My own words' } } }, 'lex', { approved: true })
  assert.equal(unwrittenPages(typed, 'lex').length, 2)
  const written = applyCopy(typed, 'lex', copyFor(typed))
  assert.equal(written.pageContent.lex.intro, 'My own words')
  assert.equal(city(written).approved, false)
  assert.equal(city(applyCopy(written, 'lex', copyFor(typed))).facts.length, 1)
  const removed = removeCity(written, 'lex')
  assert.deepEqual([removed.locations, removed.pageContent], [[], {}])
  assert.equal(applyCopy(removed, 'lex', copyFor(typed)), removed)
})

const request = copyRequest(withCity, city(withCity), cityPages(withCity, 'lex'))
const reply = (body, stop_reason = 'end_turn') => ({ messages: { create: async () => ({ stop_reason, content: [{ type: 'text', text: JSON.stringify(body) }] }) } })

test('the writer returns one finished entry per page and rejects anything less', async () => {
  const checked = readCopyRequest(JSON.parse(JSON.stringify(request)))
  const good = await writeCityCopy(checked, { client: reply(copyFor(withCity)) })
  assert.deepEqual(good.pages.map((page) => page.id), ['lex', 'lex:service-1', 'lex:service-2'])
  await assert.rejects(writeCityCopy(checked, { client: reply({ pages: [], facts: [] }) }), /unfinished/)
  await assert.rejects(writeCityCopy(checked, { client: reply(copyFor(withCity), 'max_tokens') }), /could not finish/)
  assert.throws(() => readCopyRequest({ ...request, pages: Array(4).fill(request.pages[0]) }))
  assert.throws(() => readCopyRequest({ ...request, notes: 'x'.repeat(2001) }))
})

test('the writer needs a signed-in owner on HQ and a connected key', async () => {
  const names = ['GITHUB_CLIENT_ID', 'GITHUB_CLIENT_SECRET', 'ADMIN_GITHUB_USERS', 'SESSION_SECRET', 'ANTHROPIC_API_KEY']
  const before = Object.fromEntries(names.map((name) => [name, process.env[name]]))
  Object.assign(process.env, { GITHUB_CLIENT_ID: 'a', GITHUB_CLIENT_SECRET: 'b', ADMIN_GITHUB_USERS: 'owner', SESSION_SECRET: 's'.repeat(32) })
  delete process.env.ANTHROPIC_API_KEY
  try {
    const call = (headers) => cityCopy(new Request('https://hq.example/api/city-copy', { method: 'POST', headers, body: JSON.stringify(request) }))
    const cookie = sessionCookie({ id: 1, login: 'owner' }).split(';')[0]
    assert.equal((await call({ origin: 'https://hq.example' })).status, 401)
    assert.equal((await call({ cookie, origin: 'https://other.example' })).status, 403)
    assert.equal((await call({ cookie, origin: 'https://hq.example' })).status, 503)
  } finally {
    for (const name of names) before[name] === undefined ? delete process.env[name] : process.env[name] = before[name]
  }
})

test('a copy is held back without taking down the approved city it repeats', () => {
  const approved = updateCity(tick(applyCopy(withCity, 'lex', copyFor(withCity))), 'lex', { approved: true })
  const camden = newCity({ city: 'Camden', state: 'SC' }, 'cam')
  const draft = { ...approved, locations: [...approved.locations, camden],
    pageContent: { ...approved.pageContent, cam: { intro: 'Camden intro 0' } } }
  const live = (site) => Object.keys(generatedSiteFiles(site)).filter((path) => /^(lexington|camden)/.test(path)).length
  assert.match(cityIssues(draft, camden).join(), /same text as another page/)
  assert.equal(live(draft), 3)
  const both = updateCity(draft, 'cam', { approved: true })
  both.pageContent = { ...both.pageContent, 'cam:service-1': { intro: 'Own words' }, 'cam:service-2': { intro: 'More own words' } }
  assert.equal(live(both), 3, 'only the later copy is held back')
})
