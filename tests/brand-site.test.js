import test from 'node:test'
import assert from 'node:assert/strict'
import { addArticles, articleIdeas } from '../src/lib/articles.js'
import { brandIdeas } from '../src/lib/brandNames.js'
import { applyCopy, copyRequest, LAUNCH, launchCheck, launchCity, launchPages, sampleCopy, unwrittenPages } from '../src/lib/cityPages.js'
import { nichePlans, planFor, withIds } from '../src/lib/nichePlans.js'
import { checkPage, siteMap } from '../src/lib/seoCheck.js'
import { generatedPages, generatedSiteFiles, newDraft, renderGeneratedPage, suggestedTemplate } from '../src/lib/siteGenerator.js'
import { lookUp } from '../netlify/functions/domain-check.js'
import { readCopyRequest } from '../netlify/lib/cityCopy.js'

const start = (keyword, name = 'Dayton Concrete Repair') => newDraft({ name, city: 'Dayton', state: 'OH', keyword, domain: 'daytonconcreterepair.com', phone: '9375551234' }, suggestedTemplate(keyword).id, 'd1', withIds(planFor(keyword)))
const write = (draft) => applyCopy(draft, LAUNCH, sampleCopy(copyRequest(draft, launchCity(draft), unwrittenPages(draft, LAUNCH))))

test('brand ideas lead with the exact search and its domain', () => {
  const ideas = brandIdeas({ city: 'columbus', state: 'oh', keyword: 'foundation repair' })
  assert.deepEqual(ideas[0], { name: 'Columbus Foundation Repair', why: 'The exact search', domain: 'columbusfoundationrepair.com' })
  assert.equal(new Set(ideas.map((item) => item.domain)).size, ideas.length)
  assert.deepEqual(brandIdeas({ city: '', keyword: 'x' }), [])
})

test('a domain is only called free when the registry does not know it', async () => {
  const says = (status) => async () => new Response('', { status })
  assert.equal(await lookUp('a.com', says(404)), 'open')
  assert.equal(await lookUp('a.com', says(200)), 'taken')
  assert.equal(await lookUp('a.com', says(429)), 'unknown')
  assert.equal(await lookUp('a.com', async () => { throw new Error('down') }), 'unknown')
})

test('guides come from real questions and the niche, and every planned guide supports a service on the site', () => {
  for (const sample of ['sewer repair', 'sandblasting', 'pest control', 'drywall repair', 'tire repair', 'roadside assistance', 'water heater repair', 'porta potty rental', 'concrete repair', 'cabinets', 'tree removal']) {
    const draft = newDraft({ name: 'X', city: 'Dayton', state: 'OH', keyword: sample }, 'blank', 'd', withIds(planFor(sample)))
    const ideas = articleIdeas(draft)
    assert.equal(ideas.length, 6, sample)
    for (const idea of ideas) assert.ok(idea.serviceId, `${sample}: ${idea.title}`)
  }
  const draft = { ...start('concrete repair'), searches: ['concrete repair cost', 'why do concrete driveways crack'] }
  assert.deepEqual(articleIdeas(draft)[0], { title: 'Why do concrete driveways crack', from: 'Asked on Google', serviceId: draft.services.find((item) => item.title === 'Concrete Driveways').id })
  assert.equal(nichePlans.length, 18)
  assert.equal(planFor('Basement mold removal'), planFor('Mold remediation'))
  assert.match(planFor('French drain installation').services?.[0]?.name || JSON.stringify(planFor('French drain installation')), /French|Drain/)
})

test('a guide gets its own address, links to its service, and the service links back', () => {
  let draft = start('concrete repair')
  const driveway = draft.services.find((item) => item.title === 'Concrete Driveways')
  draft = addArticles(draft, [{ title: 'How long before you can drive on new concrete?', serviceId: driveway.id }], () => 'g1')
  assert.ok(!launchPages(draft).some((page) => page.id === 'guides'), 'no empty guide list goes live')
  assert.equal(readCopyRequest(copyRequest(draft, launchCity(draft), generatedPages(draft).filter((page) => page.id === 'g1'))).pages[0].role, 'guide')
  draft = write(draft)
  const files = generatedSiteFiles(draft, { pages: launchPages(draft) })
  const guide = files['guides/how-long-before-you-can-drive-on-new-concrete/index.html']
  assert.match(guide, /href="\/services\/concrete-driveways\/"/)
  assert.match(guide, /"@type":"Article"/)
  assert.match(files['services/concrete-driveways/index.html'], /href="\/guides\/how-long-before/)
  assert.match(files['guides/index.html'], /href="\/guides\/how-long-before/)
  assert.deepEqual(siteMap(draft).alone, [])
})

test('the first mention of another service becomes a link, once, and text stays escaped', () => {
  const draft = start('concrete repair')
  const page = generatedPages(draft).find((item) => item.label === 'Concrete Patios')
  draft.pageContent[page.id] = { intro: 'x', sections: [{ heading: 'Cracks', text: 'Ask about concrete sealing <b>early</b>. Concrete sealing helps. So do concrete patios.' }] }
  const html = renderGeneratedPage(draft, page)
  assert.match(html, /Ask about <a href="\/services\/concrete-sealing\/" {2}>concrete sealing<\/a> &lt;b&gt;early&lt;\/b&gt;\. Concrete sealing helps\. So do concrete patios\./)
})

test('each trade starts with its own design, and the search is in the title, H1 and an H2', () => {
  const looks = new Set()
  for (const keyword of ['Sewer repair', 'Sandblasting', 'Pest control', 'Drywall repair', 'Tire repair', 'Roadside assistance', 'Porta potty rental', 'Concrete repair']) {
    const draft = start(keyword, 'Dayton Brand')
    const home = generatedSiteFiles(draft)['index.html']
    looks.add(/<body class="([^"]+)"/.exec(home)[1] + /--hero:#\w+/.exec(home)[0])
    assert.match(home, new RegExp(`<title>${keyword} in Dayton, OH \\| Dayton Brand</title>`))
    assert.match(home, new RegExp(`<h1>${keyword} in Dayton, OH</h1>`))
    assert.match(home, new RegExp(`<h2>${keyword} services in Dayton</h2>`))
    assert.equal(home.match(/<h1/g).length, 1)
  }
  assert.equal(looks.size, 8)
})

test('the SEO check names what is missing and clears once it is there', () => {
  let draft = write(start('Concrete repair'))
  const page = () => generatedPages(draft).find((item) => item.label === 'Concrete Patios')
  const failing = () => checkPage(draft, page()).checks.filter((item) => !item.ok).map((item) => item.section)
  draft.pageContent[page().id].title = 'Outdoor living'
  assert.ok(failing().includes('seo'))
  delete draft.pageContent[page().id].title
  assert.ok(!failing().includes('seo'))
  assert.equal(launchCheck(draft).stops.some((item) => /headline/.test(item.text)), false)
})

test('people can ask for help without knowing the service, and call from a phone in one tap', () => {
  const draft = start('Concrete repair')
  const html = generatedSiteFiles(draft, { forms: true })['services/concrete-patios/index.html']
  assert.match(html, /<select name="service"><option>Not sure, please help me<\/option>/)
  assert.match(html, /<option selected>Concrete Patios<\/option>/)
  assert.match(html, /class="quick-bar"><a {2}href="tel:\+19375551234"/)
  assert.doesNotMatch(html, /<textarea[^>]*required/)
})

test('niches are any phone-driven service that goes to the customer, not only home repair', async () => {
  const { goesToCustomer } = await import('../src/lib/research.js')
  for (const name of ['Mobile Dog Grooming', 'Roadside Assistance', 'Party Rentals', 'Junk Removal', 'Mobile Notary', 'Porta Potty', 'Mobile Spa']) assert.equal(goesToCustomer(name), 'yes', name)
  for (const name of ['Nail Salon', 'Coffee Shop', 'Dog Boarding']) assert.equal(goesToCustomer(name), 'no', name)
  assert.equal(goesToCustomer('Life Coaching'), 'unknown')
  const looks = Object.entries({ 'Mobile dog grooming': 'care', 'Bounce house rental': 'event', 'Junk removal': 'haul', 'House cleaning': 'shine', 'Locksmith': 'visit', 'Drain cleaning': 'sewer', 'Mobile tire repair': 'tire', 'Foundation repair': 'ground', 'French drain installation': 'ground', 'Mold remediation': 'remedy', 'Basement mold removal': 'remedy', 'Crawl space mold removal': 'remedy', 'Basement waterproofing': 'ground', 'Grease trap cleaning': 'facility', 'Parking lot striping': 'lot', 'Water well drilling': 'well' })
  for (const [keyword, look] of looks) assert.equal(suggestedTemplate(keyword)?.id, look, keyword)
  const draft = newDraft({ name: 'Dayton Dog Grooming', city: 'Dayton', state: 'OH', keyword: 'Mobile dog grooming' }, 'care', 'd')
  assert.match(generatedSiteFiles(draft)['index.html'], /<body class="starter look-care">[\s\S]*Where should we come\?/)
  assert.equal(articleIdeas(draft).length, 6)
})
