import { withPlans } from '../lib/seoPlan'

// DEMO DATA for the Rankings page. Live data has the same shape: see netlify/lib/rankings.js.
const weeksAgo = (n) => new Date(Date.now() - n * 7 * 86_400_000).toISOString().slice(0, 10)
const kw = (id, siteId, site, keyword, city, places, features, map = null) => {
  const history = places.map((position, i) => ({ date: weeksAgo(places.length - 1 - i), position, map }))
  return { id, siteId, site, keyword, city, position: places.at(-1) ?? null, map, features, page: '', checked: history.at(-1)?.date || '', problem: '', history, seen: null }
}
const base = {
  connected: true, left: 163, perMonth: 250,
  keywords: [
    kw('r1', 'w2', 'Curbside Auto', 'roadside assistance fresno', 'Fresno, CA', [14, 12, 9, 8, 6, 4], ['Map pack', 'Ads', 'People also ask'], 2),
    kw('r2', 'w2', 'Curbside Auto', 'flat tire repair fresno', 'Fresno, CA', [9, 9, 7, 7, 6, 6], ['Map pack', 'Ads']),
    kw('r3', 'w2', 'Curbside Auto', 'jump start service visalia', 'Visalia, CA', [22, 19, 18, 15, 13, 11], ['Map pack', 'Videos']),
    kw('r4', 'w1', 'Appliance Heros', 'water heater replacement fargo', 'Fargo, ND', [null, null, 28, 24, 19, 17], ['Map pack', 'Ads', 'AI Overview']),
    kw('r5', 'w1', 'Appliance Heros', 'water heater repair savannah', 'Savannah, GA', [18, 17, 20, 21, 23, 26], ['Map pack', 'Ads', 'People also ask']),
    kw('r6', 'w1', 'Appliance Heros', 'emergency water heater columbia sc', 'Columbia, SC', [null, null, null, null], ['Map pack', 'Ads']),
    kw('r7', 'w3', 'Porta Potty', 'porta potty rental fresno', 'Fresno, CA', [], []),
  ],
}

// A made-up website and page one, so the plans can be tried without live data.
const page = (path, title, h1, words, more = {}) => ({ path, title, h1: [h1], h2: ['How it works', 'Flat tire repair on the road', 'Areas we cover'], h3: [], social: { facebook: 'https://facebook.com/curbside-sample' }, asks: [], links: [], menu: ['/', '/fresno-ca', '/visalia-ca'], schema: [], images: 2, bare: 0, tel: true, form: true, canonical: '', noindex: false, words, text: title, ...more })
const links = ['/fresno-ca/roadside-assistance', '/fresno-ca/flat-tire-repair']
const curbside = {
  hosts: ['curbside.example'], at: new Date().toISOString(), problem: '', more: false,
  pages: [
    page('/', 'Curbside Auto | Roadside Help', 'Roadside help that comes to you', 620, { links: ['/fresno-ca', ...links] }),
    page('/fresno-ca', 'Roadside Help in Fresno, CA', 'Roadside help in Fresno', 540, { links }),
    page('/fresno-ca/roadside-assistance', 'Roadside Assistance in Fresno, CA', '24 hour roadside assistance in Fresno', 910, { h2: ['Roadside assistance for every car', 'Jump starts', 'Lockouts', 'Fuel delivery'], asks: ['How fast can you get to me?'], schema: ['AutoRepair'] }),
    page('/fresno-ca/flat-tire-repair', 'Flat Tires | Curbside Auto', 'We fix flats', 240, { images: 1, bare: 1 }),
    page('/visalia-ca', 'Roadside Help in Visalia, CA', 'Roadside help in Visalia', 410),
  ],
  changes: [{ date: weeksAgo(2), path: '/fresno-ca/roadside-assistance', what: '310 words added' }, { date: weeksAgo(4), path: '/fresno-ca/roadside-assistance', what: 'New title: “Roadside Assistance in Fresno, CA”' }],
}
const seen = (questions, related, posts) => ({ room: 62, exact: 3, questions, related, posts, results: [['Flat Tire Repair Fresno | 24/7', 'tires.example', 'business'], ['Best Tire Repair in Fresno', 'yelp.com', 'directory'], ['Who fixes flats at night in Fresno?', 'reddit.com', 'post'], ['Mobile Tire Service', 'mobile-tires.example', 'business']].map(([title, site, kind]) => ({ title, site, link: `https://${site}/`, kind, exact: kind === 'business' })) })
const pageOne = {
  r1: seen(['How much does roadside assistance cost?', 'How fast can roadside assistance get to me?'], ['24 hour roadside assistance fresno', 'towing fresno ca', 'mobile battery replacement fresno'], ['Reddit']),
  r2: seen(['How much does it cost to fix a flat tire?', 'Can a flat tire be repaired on the road?', 'Is it safe to drive on a plugged tire?'], ['mobile tire repair fresno', '24 hour tire repair fresno', 'tire patch cost fresno'], ['Reddit', 'YouTube']),
}
const rivals = { at: new Date().toISOString(), words: 1150, pages: [{ site: 'tires.example', words: 1240, headings: 12, questions: 6 }, { site: 'mobile-tires.example', words: 1060, headings: 9, questions: 4 }], terms: ['tire pressure', 'spare tire', 'plug and patch', 'lug nuts', 'tread depth', 'sidewall', 'valve stem', 'run flat'].map((text) => ({ text, sites: 2 })) }
const keywords = base.keywords.map((k) => ({ ...k, seen: pageOne[k.id] || null }))
export const demoRankings = { ...base, ...withPlans(keywords, { sites: { w2: curbside }, notes: { r2: { rivals, posts: {} }, r1: { posts: { YouTube: { url: 'https://youtube.com/watch?v=sample', date: weeksAgo(3) } } } }, research: { w2: [{ ideas: ['mobile tire repair', 'car lockout service'], checks: { a: { city: 'Fresno', state: 'CA', keyword: 'mobile mechanic', room: 66 } } }] } }) }
