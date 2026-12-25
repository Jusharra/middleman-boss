import test, { beforeEach } from 'node:test'
import assert from 'node:assert/strict'
import api from '../netlify/functions/rankings.js'
import { checkDue } from '../netlify/lib/rankings.js'
import { sessionCookie } from '../netlify/lib/session.js'
import { VIEWS, cityOf, keywordLines, moved, movedMonth, siteHealth } from '../src/lib/rankings.js'
import { fakeAirtable, ids } from './fixtures.js'

const KEY = 'k'.repeat(64)
const kid = 'rec' + 'K'.repeat(14)
let air, asked, pages, left
beforeEach(() => {
  Object.assign(process.env, { GITHUB_CLIENT_ID: 'id', GITHUB_CLIENT_SECRET: 's', ADMIN_GITHUB_USERS: 'boss', SESSION_SECRET: 'x'.repeat(32), AIRTABLE_TOKEN: 't', AIRTABLE_BASE_ID: 'b' })
  air = fakeAirtable()
  Object.assign(air.tables.Sites[0].fields, { 'Custom Domain': 'https://heros.example', 'Netlify URL': 'https://heros.netlify.app' })
  Object.assign(air.tables, { Connections: [], 'Rank History': [], Keywords: [{ id: kid, fields: { Keyword: 'water heater fargo', Site: [ids.site], 'Search City': 'Fargo, ND' } }] })
  asked = []
  left = 100
  const others = (n) => Array.from({ length: n }, (_, i) => ({ position: i + 1, link: `https://other${i}.example/heros.example` }))
  pages = [{ organic_results: others(9), ads: [{}], local_results: { places: [{ links: { website: 'https://a.example' } }, { links: { website: 'http://www.heros.example/x' } }] }, related_questions: [] }, { organic_results: [...others(3), { position: 4, link: 'https://www.heros.example/fargo-nd/' }] }]
  globalThis.fetch = async (input, options) => {
    const url = new URL(input)
    if (url.hostname !== 'serpapi.com') return air.handler(input, options)
    if (url.searchParams.get('api_key') !== KEY) return Response.json({ error: 'Invalid API key' }, { status: 401 })
    if (url.pathname === '/account.json') return Response.json({ total_searches_left: left, searches_per_month: 250 })
    asked.push(url.searchParams)
    return Response.json(pages[Number(url.searchParams.get('start') || 0) / 10] || { error: "Google hasn't returned any results for this query." })
  }
})
const call = async (body, cookie = sessionCookie({ id: 1, login: 'boss' }).split(';')[0]) => {
  const res = await api(new Request('https://hq.example/api/rankings', { method: body ? 'POST' : 'GET', headers: { cookie, 'content-type': 'application/json' }, body: body && JSON.stringify(body) }))
  return { status: res.status, body: await res.json() }
}
const row = () => air.tables.Keywords[0].fields

test('nothing works without a sign-in', async () => {
  assert.equal((await call(null, '')).status, 401)
  assert.equal((await call({ action: 'connect', key: KEY }, '')).status, 401)
  assert.equal(air.writes.length, 0)
})

test('a wrong key is refused, a good one is saved encrypted and never sent back', async () => {
  assert.equal((await call({ action: 'connect', key: 'w'.repeat(64) })).status, 502)
  assert.equal(air.writes.length, 0)
  assert.equal((await call({ action: 'connect', key: ` ${KEY} ` })).status, 200)
  assert.ok(!JSON.stringify(air.tables.Connections).includes(KEY))
  const { body } = await call()
  assert.deepEqual([body.connected, body.left, body.perMonth], [true, 100, 250])
  assert.ok(!JSON.stringify(body).includes(KEY) && !JSON.stringify(body).includes('v1.'))
})

test('a check counts places across pages, and saves the map place, features and page', async () => {
  await call({ action: 'connect', key: KEY })
  assert.equal((await call({ action: 'check', id: kid })).status, 200)
  assert.deepEqual([row()['Organic Rank'], row()['Map Pack Rank'], row()['SERP Features'], row()['Ranking Page']], [13, 2, 'Ads, Map pack', 'https://www.heros.example/fargo-nd/'])
  assert.deepEqual(asked.map((a) => [a.get('location'), a.get('start')]), [['Fargo, North Dakota, United States', null], ['Fargo, North Dakota, United States', '10']])
  await call({ action: 'check', id: kid })
  assert.equal(air.tables['Rank History'].length, 1)
  assert.equal((await call()).body.keywords[0].history[0].position, 13)
})

test('a site that is not there is saved as not found', async () => {
  await call({ action: 'connect', key: KEY })
  pages = [pages[0]]
  await call({ action: 'check', id: kid })
  assert.equal(row()['Organic Rank'], null)
  assert.ok(row()['Last Checked'])
  assert.equal(air.tables['Rank History'].length, 1)
})

test('the weekly run checks only what is due, and stops when searches run short', async () => {
  assert.equal(await checkDue('2026-12-25'), 0)
  await call({ action: 'connect', key: KEY })
  left = 2
  assert.equal(await checkDue('2026-12-25'), 0)
  assert.equal(asked.length, 0)
  left = 100
  assert.equal(await checkDue('2026-12-25'), 1)
  assert.equal(await checkDue('2026-12-31'), 0)
  assert.equal(await checkDue('2027-01-01'), 1)
  assert.equal(air.tables['Rank History'].length, 2)
})

test('keywords without a website, or with a bad city, use no searches', async () => {
  await call({ action: 'connect', key: KEY })
  row()['Search City'] = 'Nowhere'
  assert.equal((await call({ action: 'check', id: kid })).status, 502)
  assert.match(row()['Check Problem'], /state/)
  assert.equal(await checkDue('2027-01-01'), 0)
  Object.assign(row(), { Site: [], 'Check Problem': '' })
  assert.equal((await call({ action: 'check', id: kid })).status, 400)
  assert.equal(asked.length, 0)
})

test('adding skips repeats, and removing takes the past checks with it', async () => {
  assert.equal((await call({ action: 'add', siteId: ids.site, city: 'fargo nd', keywords: 'Water Heater Fargo\nheater repair\nheater repair' })).status, 200)
  assert.deepEqual(air.tables.Keywords.map((k) => k.fields.Keyword), ['water heater fargo', 'heater repair'])
  assert.equal((await call({ action: 'add', siteId: ids.site, city: 'Fargo', keywords: 'x' })).status, 400)
  air.tables['Rank History'].push({ id: 'recH', fields: { Date: '2026-12-01', Keyword: [kid] } }, { id: 'recI', fields: { Date: '2026-12-01', Keyword: ['other'] } })
  await call({ action: 'remove', id: kid })
  assert.deepEqual([air.tables.Keywords.length, air.tables['Rank History'].map((r) => r.id)], [1, ['recI']])
})

test('cities, lists, movement and site health read right', () => {
  assert.equal(cityOf('charleston, west virginia').location, 'Charleston, West Virginia, United States')
  assert.equal(cityOf('kansas city MO').city, 'Kansas City, MO')
  assert.equal(cityOf('Fresno'), null)
  assert.deepEqual(keywordLines('a b\n A  B,c\n'), ['a b', 'c'])
  const k = (...places) => ({ checked: 'x', position: places.at(-1), history: places.map((position, i) => ({ date: `2026-1${i > 2 ? 2 : 1}-0${i + 1}`, position })) })
  assert.deepEqual([moved(k(12, 8)), moved(k(8, 12)), moved(k(null, 20)), moved(k(5))], [4, -4, 11, 0])
  assert.deepEqual([movedMonth(k(12, 8)), movedMonth(k(12, 8, 7, 6))], [null, 1])
  assert.ok(VIEWS.close[1](k(11)) && !VIEWS.close[1](k(10)))
  assert.deepEqual([siteHealth([k(15)]).label, siteHealth([k(4, 9)]).label, siteHealth([k(9, 4)]).label, siteHealth([{ history: [] }]).label], ['Needs SEO work', 'Needs SEO work', 'Doing well', 'Not checked yet'])
})
