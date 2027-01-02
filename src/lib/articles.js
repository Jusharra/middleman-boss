// Guides that answer the longer questions people type before they hire someone. Each one supports a service page.
import { nichePlans } from './nichePlans.js'
import { slugify } from './siteGenerator.js'

// guide title | the service page it supports
const guides = (sample, lines) => [nichePlans.find((item) => item.match.test(sample)).match, lines]
const nicheGuides = [
  guides('sewer', [
    'Why do all my drains back up at once? | Main Drain Clog Removal', 'How do you know if a sewer line is broken? | Sewer Camera Inspection',
    'Trenchless or digging: which sewer repair fits your yard? | Trenchless Sewer Repair', 'What to do in the first hour of a sewer backup | Emergency Sewer Backup Service',
    'Who pays for the sewer line, you or the city? | Main Line Replacement', 'How do tree roots get into a sewer pipe? | Tree Root Removal']),
  guides('sandblasting', [
    'How much does sandblasting cost, and what changes the price? | Mobile Sandblasting', 'Sandblasting or soda blasting: which one is safe for your surface? | Soda Blasting',
    'How do you get a trailer frame ready for blasting? | Trailer and Truck Frame Blasting', 'How soon should you paint metal after blasting? | Metal Sandblasting',
    'Can you sandblast old brick without damage? | Brick and Masonry Blasting', 'How do you keep dust down when blasting at home? | Dustless Blasting']),
  guides('pest control', [
    'How do you know if you have termites or flying ants? | Termite Inspection and Treatment', 'What to do the day you find a bed bug | Bed Bug Treatment',
    'How do mice get into a house? | Rodent Entry Point Sealing', 'How to get your home ready for a pest treatment | Recurring Pest Control',
    'Why do ants keep coming back? | Ant Control', 'What does a pest inspection cover when you buy a home? | Move-In Pest Inspection']),
  guides('drywall', [
    'How much does drywall repair cost, and what changes the price? | Drywall Hole Repair', 'Does wet drywall need to be replaced? | Water Damaged Drywall Repair',
    'Why do drywall cracks come back after you patch them? | Drywall Crack Repair', 'How do you match an old wall texture? | Drywall Texture Matching',
    'Is a popcorn ceiling safe to scrape yourself? | Popcorn Ceiling Removal', 'How long does drywall mud take to dry before paint? | Drywall Taping and Mudding']),
  guides('tire repair', [
    'Can a tire be plugged, or does it need a new one? | Tire Plug and Patch', 'How far can you drive on a spare tire? | Spare Tire Installation',
    'What to do when you get a flat on the highway | Flat Tire Change', 'Why is my tire pressure light on when the tires look fine? | TPMS Sensor Service',
    'How old is too old for an RV tire? | RV Tire Service', 'What to do about a stuck or stripped lug nut | Stuck Lug Nut Removal']),
  guides('roadside', [
    'How to stay safe while you wait for roadside help | Truck Roadside Service', 'Dead battery or bad alternator: how can you tell? | Alternator Replacement',
    'What to do if you lock your keys in the car | Car Lockout Service', 'What happens if you run out of gas on the highway? | Fuel Delivery',
    'Flatbed or hook: which tow does your car need? | Flatbed Towing', 'What to do after a crash when your car needs a tow | Accident Towing']),
  guides('water heater', [
    'Should you repair or replace your water heater? | Water Heater Replacement', 'Why is there water around my water heater? | Leaking Water Heater',
    'How long does a water heater last? | Water Heater Replacement', 'Why does my hot water run out so fast? | Thermostat and Element Replacement',
    'Tank or tankless: which water heater fits your home? | Tankless Water Heater Installation', 'What to do if your water heater smells like gas | Gas Water Heater Repair']),
  guides('porta potty', [
    'How many porta potties do you need for your event? | Event Porta Potty Rentals', 'How many toilets does a construction site need? | Construction Site Porta Potties',
    'Where should you place a porta potty at an outdoor wedding? | Wedding Restroom Rentals', 'Porta potty or restroom trailer: which one fits your event? | Restroom Trailer Rentals',
    'When do you need an accessible porta potty? | Accessible Porta Potties', 'How often does a porta potty need to be cleaned? | Porta Potty Cleaning Service']),
  guides('concrete', [
    'How much does a concrete driveway cost, and what changes the price? | Concrete Driveways', 'Can cracked concrete be repaired, or should you replace it? | Concrete Crack Repair',
    'How long before you can drive on new concrete? | Concrete Driveways', 'Why does a concrete slab sink? | Concrete Leveling',
    'How often should you seal concrete? | Concrete Sealing', 'Stamped concrete or pavers: what should you know first? | Stamped Concrete']),
  guides('cabinet', [
    'Should you reface or replace your kitchen cabinets? | Cabinet Refacing', 'How to measure a kitchen for new cabinets | Cabinet Design',
    'Custom or stock cabinets: what is the difference? | Custom Kitchen Cabinets', 'Can you paint old kitchen cabinets? | Cabinet Painting and Refinishing',
    'How long does it take to install kitchen cabinets? | Cabinet Installation', 'How do you plan a pantry that holds everything? | Pantry Cabinets']),
  guides('tree removal', [
    'How much does tree removal cost, and what changes the price? | Tree Removal', 'How do you know if a tree is dying? | Dead Tree Removal',
    'Do you need a permit to remove a tree? | Tree Removal', 'What to do when a tree falls on your house | Fallen Tree Removal',
    'When is the best time of year to trim trees? | Tree Trimming', 'Should you grind a stump or take it out? | Stump Grinding']),
]
const anyNiche = (keyword) => [
  `How much does ${keyword} cost, and what changes the price?`, `How do you know when you need ${keyword}?`, `What to ask before you hire someone for ${keyword}`,
  `How to get ready for ${keyword}`, `How long does ${keyword} take?`, `What can go wrong with ${keyword}, and how to avoid it`,
]

const plain = (text) => slugify(text).split('-').filter((word) => word.length > 2).map((word) => word.replace(/(?:ing|ed|s)$/, ''))
// The service page a question belongs to: the one that shares the most words with it.
function closest(services, question, general) {
  const have = new Set(plain(question))
  const best = services.map((service) => ({ service, hits: plain(service.title).filter((word) => have.has(word) && !general.has(word)).length })).sort((a, b) => b.hits - a.hits)[0]
  return best?.hits ? best.service.id : ''
}
const isQuestion = (text) => /\?$|^(?:how|what|why|when|where|who|which|can|do|does|is|are|should|will)\b/i.test(text)

export const MAX_ARTICLES = 30
export const articlesOf = (draft) => (draft.extraPages || []).filter((page) => page.kind === 'article')

// Ideas that are not on the site yet. What Google showed for the campaign comes first.
export function articleIdeas(draft) {
  const taken = new Set((draft.extraPages || []).map((page) => slugify(page.title)))
  const keyword = String(draft.keyword || '').trim()
  const general = new Set(plain(keyword))
  const asked = (draft.searches || []).filter(isQuestion).map((text) => ({ title: text[0].toUpperCase() + text.slice(1), from: 'Asked on Google', serviceId: closest(draft.services, text, general) }))
  const known = nicheGuides.find(([match]) => match.test(keyword))?.[1]
  const planned = known
    ? known.map((line) => { const [title, service] = line.split(' | '); return { title, from: 'For this niche', serviceId: draft.services.find((item) => slugify(item.title) === slugify(service))?.id || '' } })
    : anyNiche(keyword.toLowerCase()).map((title) => ({ title, from: 'For this niche', serviceId: '' }))
  return [...asked, ...planned].filter(({ title }) => { const key = slugify(title); return key && !taken.has(key) && taken.add(key) })
}

export const addArticles = (draft, ideas, newId = () => `page-${crypto.randomUUID()}`) => ({
  ...draft, extraPages: [...(draft.extraPages || []), ...ideas.slice(0, Math.max(0, MAX_ARTICLES - articlesOf(draft).length)).map(({ title, serviceId = '' }) => ({ id: newId(), kind: 'article', title, text: '', serviceId }))],
})
