import test from 'node:test'
import assert from 'node:assert/strict'
import { applyMenu, findMenu } from '../netlify/lib/siteMenu.js'
import { buildChanges } from '../netlify/lib/siteRepo.js'
import { menuOf, MENUS, readMenu, renderMenu } from '../src/lib/menus.js'
import { generatedSiteFiles, newDraft, templates } from '../src/lib/siteGenerator.js'

const tree = { groups: [{ label: 'Services', anchor: '/#services', links: [{ label: 'Oven <b>', path: '/services/oven/' }] }, { label: 'Areas', anchor: '', links: [{ label: 'Clovis', path: '/locations/clovis-ca/' }] }], ends: [{ label: 'Contact', path: '/contact/' }] }

test('every design starts with a menu that no other design has', () => {
  const kinds = templates.map((item) => { const { style, tone } = menuOf(item.id); return `${style} ${tone}` })
  assert.equal(new Set(kinds).size, templates.length)
  assert.equal(new Set(templates.map((item) => menuOf(item.id).style)).size, Object.keys(MENUS).length)
  assert.equal(menuOf('tire', 'row').style, 'row')
  assert.equal(menuOf('tire', '', false).labels.services, 'Services')
})

test('every kind of menu leads to every page, or to the part of the home page that lists them', () => {
  for (const style of Object.keys(MENUS)) {
    const html = renderMenu({ style, tone: 'line' }, tree)
    assert.match(html, style === 'plain' ? /href="\/#services"/ : /href="\/services\/oven\/"/)
    assert.match(html, /href="\/locations\/clovis-ca\/"/)
    assert.match(html, /href="\/contact\/"/)
    assert.doesNotMatch(html, /<b>/)
  }
})

test('a website made here changes its menu on every page', () => {
  const draft = newDraft({ name: 'Bob', city: 'Fresno', state: 'CA', keyword: 'Tire repair' }, 'tire', 'd1')
  const files = generatedSiteFiles(draft)
  assert.deepEqual(findMenu(files), { style: 'side', tone: 'box', own: true })
  const changed = buildChanges(files, { menu: readMenu({ style: 'row', tone: 'box', tree }) })
  const pages = Object.keys(files).filter((file) => /\.html$/.test(file))
  assert.deepEqual(Object.keys(changed).sort(), pages.sort())
  assert.equal(findMenu({ ...files, ...changed }).style, 'row')
  assert.match(changed['contact/index.html'], /href="\/contact\/" aria-current="page"/)
})

test('any other website gets the menu from one file, and can go back to its own', () => {
  const files = { 'index.html': '<html><body><div id="root"></div></body></html>', 'src/App.jsx': 'export default 1' }
  const first = applyMenu(files, [], readMenu({ style: 'side', tone: 'pill', tree }))
  assert.deepEqual(Object.keys(first).sort(), ['index.html', 'public/hq-menu.js'])
  assert.doesNotThrow(() => new Function(first['public/hq-menu.js']))
  const now = { ...files, ...first }
  assert.deepEqual(findMenu(now), { style: 'side', tone: 'pill', own: false })
  const page = applyMenu({ ...now, 'public/a/index.html': '<body></body>' }, [], null)
  assert.match(page['public/a/index.html'], /src="\/hq-menu\.js"/)
  const back = { ...now, ...applyMenu(now, [], { style: '' }) }
  assert.equal(findMenu(back).style || '', '')
  assert.deepEqual(applyMenu(files, [], null), {})
  assert.deepEqual(applyMenu(files, [], { style: '' }), {})
})

test('menu links from the browser are checked', () => {
  assert.throws(() => readMenu({ style: 'nope', tree }))
  assert.throws(() => readMenu({ style: 'drop', tree: {} }))
  const read = readMenu({ style: 'drop', tone: 'x', tree: { groups: [], ends: [{ label: 'a', path: 'javascript:1' }, { label: 'b', path: '//evil.example' }, { label: 'c', path: '/c' }] } })
  assert.deepEqual([read.tone, read.tree.ends], ['line', [{ label: 'c', path: '/c' }]])
})
