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
    'index.html', 'columbia-sc/index.html', 'services/water-heater-repair/index.html',
    'services/water-heater-replacement/index.html', 'contact/index.html', 'sitemap.xml', 'robots.txt',
  ])
  assert.match(files['sitemap.xml'], /<loc>https:\/\/columbia-water-heater\.example\/services\/water-heater-repair\/<\/loc>/)
  assert.match(files['index.html'], /href="tel:\+18035550142"/)
  assert.doesNotMatch(files['index.html'], /data-call|postMessage/)
})

test('business address is private by default and optional on the public site', () => {
  const withAddress = { ...draft, businessAddress: '42 Sample Avenue\nColumbia, SC' }
  const privateFiles = generatedSiteFiles(withAddress)
  assert(Object.values(privateFiles).every((file) => !file.includes('42 Sample Avenue')))
  const publicFiles = generatedSiteFiles({ ...withAddress, showAddress: true })
  assert.match(publicFiles['contact/index.html'], /data-hq-nap="contact"><strong[^>]*>[^<]+<\/strong><br \/><span data-nap="address">42 Sample Avenue<br \/>Columbia, SC<\/span><br \/><a data-nap="phone"/)
  assert.match(publicFiles['contact/index.html'], /<form id="quote">/)
  assert.match(publicFiles['index.html'], /<footer>[\s\S]*data-hq-nap="footer">[\s\S]*42 Sample Avenue/)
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

test('each starter layout and palette changes the generated appearance', () => {
  const project = newDraft(draft, 'project', 'project-draft')
  const response = newDraft(draft, 'response', 'response-draft')
  assert.match(generatedSiteFiles(project)['index.html'], /--hero:#f0d8c6[\s\S]*<body class="project">/)
  assert.match(generatedSiteFiles(response)['index.html'], /--hero:#15243d[\s\S]*<body class="response">/)
})

test('the site templates keep the menu, homepage quote, and uploaded photo in their generated layouts', () => {
  const photo = 'data:image/png;base64,iVBORw0KGgo='
  for (const id of ['water-heater', 'project', 'response', 'blank']) {
    const site = { ...newDraft(draft, id, `draft-${id}`), photo }
    const files = generatedSiteFiles(site)
    const markup = files['index.html']
    const menu = /<nav class="site-menu" aria-label="Main menu">(.*?)<\/nav>/.exec(markup)[1]
    for (const [, href] of menu.matchAll(/href="([^"]+)"/g)) assert.ok(files[`${href.slice(1)}index.html`], href)
    assert.match(menu, /<summary>Services<\/summary>.*<summary>Locations<\/summary>/)
    assert.match(markup, /href="tel:\+18035550142"/)
    assert.match(markup, /<form id="quote">/)
    assert.ok(markup.includes(`src="${photo}"`))
    if (id === 'response') assert.match(markup, /class="quote-band".*<form id="quote">/)
    if (id === 'project' || id === 'water-heater') assert.match(markup, /class="hero-background"/)
  }
})

test('a water-heater design can start a cabinet draft without unrelated niche text', () => {
  const cabinets = newDraft({ ...draft, city: 'Dayton', state: 'OH', name: 'Dayton Kitchen Cabinets', keyword: 'Kitchen cabinets' }, 'water-heater', 'cabinet-draft')
  const site = generatedSiteFiles(cabinets)
  assert.match(site['index.html'], /<h1>Kitchen cabinets in Dayton, OH<\/h1>/)
  assert.doesNotMatch(site['index.html'], /water heater/i)
  assert.ok(site['services/kitchen-cabinets/index.html'])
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
