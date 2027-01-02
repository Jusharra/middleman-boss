import test from 'node:test'
import assert from 'node:assert/strict'
import { currentPhase, draftPhases, progress, sitePhases } from '../src/lib/launchTracker.js'
import { newDraft } from '../src/lib/siteGenerator.js'
import { planFor, withIds } from '../src/lib/nichePlans.js'

const draft = newDraft({ name: 'Coastal Heater', city: 'Columbia', state: 'SC', keyword: 'water heater repair', nicheId: 'n', phone: '(803) 555-0142' }, 'water-heater', 'd1', withIds(planFor('water heater repair')))
const step = (phases, id) => phases.flatMap((phase) => phase.items).find((item) => item.id === id)
const page = {
  pages: ['/', '/contact', '/services/drain', '/services/tank', '/guides/how-long', '/fresno-ca'],
  cities: { cities: [{ slug: 'fresno-ca' }], model: { slug: 'fresno-ca' } },
}
const business = { name: 'Heros', phone: '(555) 555-0100', address: '', email: 'a@heros.example' }

test('a new draft starts at planning pages and needs only its home page to go live', () => {
  const { phases, check } = draftPhases(draft)
  assert.equal(currentPhase(phases).id, 'pages')
  assert.equal(step(phases, 'services').have, 15)
  assert.equal(step(phases, 'services').done, true)
  assert.equal(step(phases, 'locations').done, false)
  assert.equal(step(phases, 'phone').text, 'Replace the sample phone number')
  assert.equal(step(phases, 'home').must, true)
  assert.ok(check.stops.some((stop) => stop.text === 'Write the home page'))
  const written = { ...draft, phone: '(803) 234-5678', pageContent: { home: { sections: [{ heading: 'One', text: 'Two' }] } } }
  const next = draftPhases(written, { live: true, requestEmail: 'me@hq.example' })
  assert.deepEqual(next.check.stops, [])
  assert.equal(step(next.phases, 'home').done, true)
  assert.equal(step(next.phases, 'requests').done, true)
  assert.equal(next.phases.at(-1).left, 0)
  assert.ok(progress(next.phases) > progress(phases))
})

test('a live website gets the same five phases, counted from its own pages', () => {
  const home = { fields: [{ kind: 'heading', zone: '' }, { kind: 'text', zone: 'faq' }], images: [{ top: true }] }
  const { phases } = sitePhases(page, { business, home, forms: { on: true, email: '' }, changes: 2 })
  assert.deepEqual(phases.map(({ id, label }) => [id, label]), draftPhases(draft).phases.map(({ id, label }) => [id, label]))
  assert.deepEqual(['services', 'locations', 'guides'].map((id) => step(phases, id).have), [2, 1, 1])
  assert.deepEqual(['phone', 'address', 'email', 'requests', 'faq', 'photos', 'jobs', 'reviews', 'online', 'publish'].map((id) => step(phases, id).done), [false, false, true, false, true, false, false, false, true, false])
  assert.equal(step(phases, 'publish').text, 'Publish 2 changes')
  // Before the home page is read, its steps are left out instead of shown as missing.
  const early = sitePhases(page, { business }).phases
  assert.equal(step(early, 'faq'), undefined)
  assert.ok(Number.isFinite(progress(early)))
})
