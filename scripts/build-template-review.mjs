import { mkdirSync, readFileSync, writeFileSync } from 'node:fs'
import { dirname, join } from 'node:path'
import { generatedSiteFiles, newDraft } from '../src/lib/siteGenerator.js'

const cases = [
  { slug: 'water-heaters', template: 'water-heater', photo: 'service', name: 'Columbia Water Heater Co.', city: 'Columbia', state: 'SC', keyword: 'Water heater repair',
    headline: 'Water heater repair and replacement in Columbia', intro: 'No hot water, a leaking tank, or a unit that keeps shutting off? Tell us what you’re seeing and ask about next steps for repair or replacement.',
    area: 'West Columbia', location: 'SC', coverage: 'Ask about service in Columbia or West Columbia when you share your ZIP code.' },
  { slug: 'custom-cabinets', template: 'project', photo: 'project', name: 'Dayton Cabinet Studio', city: 'Dayton', state: 'OH', keyword: 'Custom kitchen cabinets',
    headline: 'Custom cabinets built around your kitchen', intro: 'Plan a kitchen with storage that fits the way you cook. Share measurements or a few photos to start a conversation about layout, finishes, and installation.',
    area: 'Kettering', location: 'OH', coverage: 'For a cabinet project in Dayton or Kettering, include your neighborhood, project timeline, and any drawings you already have.',
    services: [{ id: 'cabinet-design', title: 'Cabinet Design', text: 'Start with the room dimensions, appliance locations, and what you want your storage to do.' }, { id: 'cabinet-installation', title: 'Cabinet Installation', text: 'Share details about existing cabinetry, access, and the finish you have in mind.' }] },
  { slug: 'roadside-help', template: 'response', photo: 'response', name: 'River City Roadside', city: 'Dayton', state: 'OH', keyword: 'Roadside help',
    headline: 'Roadside help in Dayton', intro: 'Tell us your nearest cross street, vehicle type, and what happened so we can help you find the right roadside service.',
    area: 'Beavercreek', location: 'OH', coverage: 'Share your exact location and vehicle details when you ask about service in Dayton or Beavercreek.',
    services: [{ id: 'jump-start', title: 'Battery Jump Start', text: 'Tell us whether the vehicle cranks and whether you can safely reach the battery.' }, { id: 'flat-tire', title: 'Flat Tire Help', text: 'Let us know which tire is flat and whether your vehicle has a spare.' }] },
]

for (const sample of cases) {
  const draft = newDraft({ ...sample, phone: '(937) 555-0142', domain: '' }, sample.template, sample.slug)
  draft.headline = sample.headline
  draft.intro = sample.intro
  draft.coverage = sample.coverage
  draft.callText = sample.template === 'response' ? 'Call roadside help' : 'Call for a quote'
  draft.locations = [{ id: 'nearby', city: sample.area, state: sample.location }]
  if (sample.services) draft.services = sample.services
  draft.photo = `data:image/webp;base64,${readFileSync(new URL(`../review-assets/${sample.photo}.webp`, import.meta.url)).toString('base64')}`

  for (const [file, value] of Object.entries(generatedSiteFiles(draft))) {
    const path = join('dist-preview', 'examples', sample.slug, file)
    mkdirSync(dirname(path), { recursive: true })
    const content = file.endsWith('.html') ? value.replace(/href="\/(?!\/)/g, `href="/examples/${sample.slug}/`) : value
    writeFileSync(path, content)
  }
}
