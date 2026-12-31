import test from 'node:test'
import assert from 'node:assert/strict'
import { generatedPages, generatedSiteFiles, newDraft, renderGeneratedPage, testAttribution } from '../src/lib/siteGenerator.js'

const draft = newDraft({
  name: 'Columbia Water Heater Co.', city: 'Columbia', state: 'SC', keyword: 'water heater repair',
  nicheId: 'water-heater-niche', phone: '(803) 555-0142', domain: 'columbia-water-heater.example',
}, 'water-heater', 'draft-123')

test('the template generates homepage, city, service and contact routes and a matching sitemap', () => {
  const files = generatedSiteFiles(draft)
  assert.deepEqual(Object.keys(files), [
    'index.html', 'columbia-sc/index.html', 'columbia-sc/water-heater-repair/index.html',
    'columbia-sc/water-heater-replacement/index.html', 'contact/index.html', 'sitemap.xml', 'robots.txt',
  ])
  assert.match(files['sitemap.xml'], /<loc>https:\/\/columbia-water-heater\.example\/columbia-sc\/water-heater-repair\/<\/loc>/)
  assert.match(files['index.html'], /href="tel:\+18035550142"/)
  assert.doesNotMatch(files['index.html'], /data-call|postMessage/)
})

test('business address is private by default and optional on the public site', () => {
  const withAddress = { ...draft, businessAddress: '42 Sample Avenue\nColumbia, SC' }
  const privateFiles = generatedSiteFiles(withAddress)
  assert(Object.values(privateFiles).every((file) => !file.includes('42 Sample Avenue')))
  const publicFiles = generatedSiteFiles({ ...withAddress, showAddress: true })
  assert.match(publicFiles['contact/index.html'], /<address>42 Sample Avenue/)
  assert.match(publicFiles['contact/index.html'], /<form id="quote">/)
  assert.match(publicFiles['index.html'], /<footer>[\s\S]*<address>42 Sample Avenue/)
})

test('page tracking overrides render and attribute independently of the default phone', () => {
  const withOverride = { ...draft, pagePhones: { contact: '(803) 555-0149' } }
  const files = generatedSiteFiles(withOverride)
  assert.match(files['contact/index.html'], /tel:\+18035550149/)
  assert.doesNotMatch(files['contact/index.html'], /tel:\+18035550142/)
  assert.match(files['index.html'], /tel:\+18035550142/)
  assert.equal(testAttribution(withOverride, 'contact', 'call').trackingNumber, '(803) 555-0149')
})

test('twenty services and twenty locations produce forty distinct content routes', () => {
  const expanded = {
    ...draft,
    services: Array.from({ length: 20 }, (_, index) => ({ id: `service-${index}`, title: `Service ${index + 1}`, text: '' })),
    locations: Array.from({ length: 19 }, (_, index) => ({ id: `location-${index}`, city: `City ${index + 1}`, state: 'SC' })),
  }
  const pages = generatedPages(expanded)
  assert.equal(pages.filter(({ group }) => group === 'service').length, 20)
  assert.equal(pages.filter(({ group }) => group === 'location').length, 20)
  assert.equal(new Set(pages.map(({ path }) => path)).size, 42)
  assert.equal(Object.keys(generatedSiteFiles(expanded)).length, 44)
})

test('location evidence stays on its page and leads use its territory and number', () => {
  const location = { id: 'location-lexington', city: 'Lexington', state: 'SC' }
  const expanded = {
    ...draft,
    locations: [location],
    pagePhones: { [location.id]: '(803) 555-0182' },
    pageContent: { [location.id]: {
      stat: 'Lexington-specific statistic', statSource: 'Example source, 2026',
      caseTitle: 'Lexington case study', caseText: 'Approved project details',
      project: { title: 'Lexington project', caption: 'Replacement project' },
    } },
  }
  const files = generatedSiteFiles(expanded)
  assert.match(files['lexington-sc/index.html'], /Lexington-specific statistic/)
  assert.match(files['lexington-sc/index.html'], /Lexington case study/)
  assert.match(files['lexington-sc/index.html'], /Lexington project/)
  assert.doesNotMatch(files['columbia-sc/index.html'], /Lexington-specific statistic|Lexington case study/)
  const call = testAttribution(expanded, location.id, 'call')
  assert.equal(call.territoryId, 'draft-123:location-lexington')
  assert.equal(call.city, 'Lexington, SC')
  assert.equal(call.trackingNumber, '(803) 555-0182')
  assert.equal(testAttribution(expanded, location.id, 'quote').sourcePath, '/lexington-sc/')
})

test('an uploaded logo appears on every public page and rejects external image URLs', () => {
  const logo = 'data:image/png;base64,iVBORw0KGgo='
  for (const [path, html] of Object.entries(generatedSiteFiles({ ...draft, logo }))) {
    if (path.endsWith('.html')) assert(html.includes(`<img src="${logo}" alt="">`), path)
  }
  assert.doesNotMatch(generatedSiteFiles({ ...draft, logo: 'https://example.com/file.png' })['index.html'], /file\.png/)
})

test('the layouts place service content and quote forms in different sections', () => {
  const project = newDraft(draft, 'project', 'project-draft')
  const response = newDraft(draft, 'response', 'response-draft')
  assert.match(generatedSiteFiles(project)['index.html'], /--hero:#f0d8c6[\s\S]*<body class="project">/)
  assert.match(generatedSiteFiles(response)['index.html'], /--hero:#15243d[\s\S]*<body class="response">/)
  assert.match(generatedSiteFiles(draft)['index.html'], /class="split-hero"[\s\S]*<h2>Services<\/h2>[\s\S]*class="split-intake"[\s\S]*<form id="quote">/)
  assert.match(generatedSiteFiles(project)['index.html'], /class="project-hero"[\s\S]*class="project-intake"[\s\S]*<form id="quote">/)
  assert.match(generatedSiteFiles(response)['index.html'], /class="response-hero"[\s\S]*<form id="quote">[\s\S]*<h2>Services<\/h2>/)
})

test('a layout can be used in another niche without importing water heater copy', () => {
  const cabinet = newDraft({ ...draft, name: 'Dayton Kitchen Cabinets', keyword: 'Kitchen cabinets', city: 'Dayton', state: 'OH' }, 'water-heater', 'cabinet')
  assert.deepEqual(cabinet.services.map(({ title }) => title), ['Kitchen cabinets'])
  const files = generatedSiteFiles(cabinet)
  assert.doesNotMatch(files['index.html'], /water heater/i)
  const menu = files['index.html'].match(/<nav class="menu" aria-label="Main menu">(.*?)<\/nav>/)[1]
  assert.match(menu, /aria-current="page">Home/)
  for (const [, href] of menu.matchAll(/href="([^"]+)"/g)) assert.ok(files[`${href.slice(1)}index.html`], href)
  const preview = renderGeneratedPage(cabinet, generatedPages(cabinet)[0], { preview: true, editControls: false })
  assert.match(preview, /data-page="service-1"/)
  assert.doesNotMatch(preview, /<button[^>]*data-edit=/)
})

test('a draft without a domain does not generate canonical URLs or indexable output', () => {
  const files = generatedSiteFiles({ ...draft, domain: '' })
  assert.equal(files['sitemap.xml'], undefined)
  assert.match(files['robots.txt'], /Disallow: \//)
  assert.match(files['index.html'], /noindex,nofollow/)
  assert.doesNotMatch(files['index.html'], /rel="canonical"/)
})

test('calls and quote events point to the same city and site from the selected page', () => {
  const page = generatedPages(draft)[2]
  for (const kind of ['call', 'quote']) {
    const event = testAttribution(draft, page.id, kind)
    assert.equal(event.siteId, 'draft-123')
    assert.equal(event.territoryId, 'draft-123:columbia-sc')
    assert.equal(event.sourcePath, page.path)
  }
  assert.equal(testAttribution({ ...draft, phone: '' }, page.id, 'call'), null)
  assert.equal(testAttribution(draft, 'missing', 'quote'), null)
})

test('duplicate service titles produce unique output and draft content is escaped', () => {
  const modified = { ...draft, headline: '<img onerror=alert(1)>', services: draft.services.map((service) => ({ ...service, title: 'Same & service' })) }
  const pages = generatedPages(modified)
  assert.equal(new Set(pages.map(({ path }) => path)).size, pages.length)
  const preview = renderGeneratedPage(modified, pages[0], { preview: true })
  assert.match(preview, /&lt;img onerror=alert\(1\)&gt;/)
  assert.doesNotMatch(preview, /<img onerror/)
  assert.match(preview, /noindex,nofollow/)
})
