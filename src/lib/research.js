// Turns what Google shows into a plain answer: is there room on page one for a new site, and where else could it show up?
import { areaOf } from './cities.js'
import { stateName } from './rankings.js'
import { slugify } from './siteGenerator.js'

const DIRECTORIES = /(?:^|\.)(?:yelp|angi|angieslist|homeadvisor|thumbtack|bbb|yellowpages|mapquest|houzz|porch|homeguide|networx|expertise|threebestrated|birdeye|manta|superpages|chamberofcommerce|forbes|bobvila|thisoldhouse|consumeraffairs|trustpilot|indeed|ziprecruiter|nextdoor|groupon|buildzoom|fixr|homedepot|lowes|todayshomeowner|usnews)\.[a-z.]+$/i
// Sites where anyone can post, so an article or a video there can rank before a new website does.
const POSTING = { youtube: 'YouTube', reddit: 'Reddit', quora: 'Quora', medium: 'Medium', linkedin: 'LinkedIn', facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok', pinterest: 'Pinterest', x: 'X', twitter: 'X' }
const filler = new Set(['in', 'near', 'me', 'the', 'and', 'for', 'of', 'a', 'best', 'service', 'services', 'company', 'companies'])
export const words = (text) => slugify(text).split('-').filter((word) => word && !filler.has(word)).map((word) => word.replace(/s$/, ''))
export const host = (link) => { try { return new URL(link).hostname.replace(/^www\./, '').toLowerCase() } catch { return '' } }

// What a keyword asks for without its place: "drywall repair Dallas TX" is about drywall and repair.
export const serviceWords = (keyword, city = '', state = '') => {
  const place = [city, state, stateName(state)].flatMap(words)
  return words(keyword).filter((word) => !place.includes(word))
}

export function readResult({ title = '', link = '' }, { keyword, city, state = '' }) {
  const site = host(link)
  const post = Object.keys(POSTING).find((name) => new RegExp(`(?:^|\\.)${name}\\.com$`).test(site))
  const have = new Set(words(title))
  const service = serviceWords(keyword, city, state)
  const covers = service.length > 0 && service.every((word) => have.has(word))
  const local = words(city).every((word) => have.has(word))
  const kind = post ? 'post' : DIRECTORIES.test(site) || /\.(?:gov|edu)$/.test(site) ? 'directory' : 'business'
  return { title: title.slice(0, 200), site, link, kind, exact: covers && local, ...(post && { place: POSTING[post] }) }
}

const median = (list) => [...list].sort((a, b) => a - b)[Math.floor(list.length / 2)] ?? 0
// How hard each kind of result is to pass, from 0 (easy) to 1.
const weight = (item) => item.kind === 'post' ? 0.15 : item.kind === 'directory' ? 0.5 : item.exact ? 1 : 0.45

// `page` is one page of Google from SerpApi.
export function readPageOne(page, { keyword, city, state = '' }) {
  const results = (page.organic_results || []).slice(0, 10).map((item) => readResult(item, { keyword, city, state }))
  const maps = (page.local_results?.places || []).map((item) => Number(item.reviews) || 0)
  const reviews = median(maps)
  const hard = results.length ? results.reduce((sum, item) => sum + weight(item), 0) / results.length : 1
  const room = results.length ? Math.max(0, Math.min(100, Math.round((1 - hard) * 100 - (reviews > 300 ? 10 : reviews > 100 ? 5 : 0) + 15))) : null
  const list = (items, key) => [...new Set((Array.isArray(items) ? items : []).map((item) => item[key]).filter((text) => typeof text === 'string' && text.trim()))]
  return {
    keyword, city, state, room, results, exact: results.filter((item) => item.kind === 'business' && item.exact).length,
    businesses: results.filter((item) => item.kind === 'business').length, directories: results.filter((item) => item.kind === 'directory').length,
    posts: [...new Set(results.filter((item) => item.place).map((item) => item.place))],
    map: maps.length, reviews, ads: Boolean(page.ads?.length || page.local_ads && Object.keys(page.local_ads).length), aiAnswer: Boolean(page.ai_overview),
    questions: list(page.related_questions, 'question').slice(0, 8), related: list(page.related_searches, 'query').slice(0, 10),
  }
}

export const roomLabel = (room) => room === null || room === undefined ? ['Not checked', 'gray'] : room >= 60 ? ['Good chance', 'green'] : room >= 40 ? ['Possible', 'gold'] : ['Hard', 'red']

// Jusharra's own rules for picking cities.
export const PLANS = {
  several: { label: 'Several cities together', help: '50,000 people or more in the main city, with other sizable cities close by', min: 50_000, max: 500_000 },
  one: { label: 'One city alone', help: '100,000 to 300,000 people', min: 100_000, max: 300_000 },
  unusual: { label: 'Unusual niche', help: 'Much bigger cities, 300,000 people and up', min: 300_000, max: Infinity },
}

// From the state rules tab of Jusharra's pest control sheet.
const RULES = [[/\bpest|extermina|termite/i, { LA: ['skip', 'Your pest control sheet says to skip Louisiana'], TX: ['check', 'Your pest control sheet marks Texas as unclear. Check the license rules first'] }]]
export const ruleFor = (niche, state) => RULES.find(([match]) => match.test(niche || ''))?.[1][state] || null

const fit = {
  several: (area) => Math.min(1, area.people / 200_000) * 60 + Math.min(1, (area.over50 || 0) / 4) * 40,
  one: () => 100,
  unusual: (area, home) => Math.min(100, 60 + home.people / 25_000),
}

// Out of 100. Page one counts for half once it has been checked; until then the score uses the rest.
export function scoreCity({ home, area, plan, interest, room }) {
  const parts = [
    ['City size', 0.25, Math.round(fit[plan](area, home))],
    ['Towns for location pages', 0.1, Math.round(Math.min(1, area.towns / 14) * 100)],
    ['Interest in the state', 0.15, interest ?? null],
    ['Room on page one', 0.5, room ?? null],
  ]
  const known = parts.filter(([, , value]) => value !== null)
  const total = known.reduce((sum, [, part]) => sum + part, 0)
  return { score: Math.round(known.reduce((sum, [, part, value]) => sum + part * value, 0) / total), parts, final: room !== null && room !== undefined }
}

// Every city that fits the plan, best first. Checked cities come before the rest.
// Every check of a niche. HQ keeps the details of the newest ones, and of older ones (`past`) only the city and its room.
export const allChecks = ({ checks = {}, past = [] }) => [...past, ...Object.values(checks)]
export function rankCities(all, { research, name, plan = 'several' }) {
  const best = {}
  for (const item of allChecks(research)) { const place = `${item.city}, ${item.state}`; if (item.room !== null && !(best[place] >= item.room)) best[place] = item.room }
  const known = Object.keys(research.states).length > 0
  return Object.values(all).flat().filter((home) => home.people >= PLANS[plan].min && home.people <= PLANS[plan].max).map((home) => {
    const area = areaOf(all, home)
    const room = best[`${home.city}, ${home.state}`]
    return { home, area, room, rule: ruleFor(name, home.state), ...scoreCity({ home, area, plan, interest: known ? research.states[home.state] ?? 0 : null, room }) }
  }).sort((a, b) => Number(a.rule?.[0] === 'skip') - Number(b.rule?.[0] === 'skip') || Number(b.final) - Number(a.final) || b.score - a.score || b.home.people - a.home.people)
}

// Researching a new niche: keywords and interest by state (2 searches), then page one in the best cities (1 each).
export const RESEARCH_CITIES = 5
export const RESEARCH_SEARCHES = 2 + RESEARCH_CITIES
const openRows = (rows) => rows.filter((row) => row.room === undefined && row.rule?.[0] !== 'skip')
export const citiesToCheck = (rows, count = RESEARCH_CITIES) => openRows(rows).slice(0, count).map(({ home }) => home)
// The best city of each state, so a first look covers more of the country than one metro area.
export const firstCities = (rows, count = RESEARCH_CITIES) => citiesToCheck([...new Map(openRows(rows).reverse().map((row) => [row.home.state, row])).values()].sort((a, b) => b.score - a.score || b.home.people - a.home.people), count)

// Other cities that fit the rules and have not been checked, drawn by chance from the best ones. Each draw covers different states,
// and states with no checked city come first.
export function newCities(rows, count = RESEARCH_CITIES, random = Math.random) {
  const seen = new Set(rows.filter((row) => row.room !== undefined).map((row) => row.home.state))
  const pool = openRows(rows).slice(0, 60).map((row) => ({ row, at: random() })).sort((a, b) => a.at - b.at).map(({ row }) => row)
  const used = new Set()
  const first = pool.filter(({ home }) => !used.has(home.state) && used.add(home.state)).sort((a, b) => Number(seen.has(a.home.state)) - Number(seen.has(b.home.state)))
  return [...first, ...pool.filter((row) => !first.includes(row))].slice(0, count).map(({ home }) => home)
}

// Each city once, by its best keyword.
export const bestOf = (research) => [...new Map(allChecks(research).filter((item) => item.room !== null).sort((a, b) => a.room - b.room)
  .map(({ city, state, keyword, room }) => [`${city}, ${state}`, { city, state, keyword, room }])).values()].sort((a, b) => b.room - a.room)

// What the bell says once a niche's research ends. It stays until the niche is opened.
export function researchNotice(niche, job) {
  if (!niche || !['done', 'stopped'].includes(job.state)) return null
  const time = new Date(job.at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
  const base = { id: `research-${niche.id}`, to: `/campaigns/${niche.id}`, at: job.at, time }
  if (job.state === 'stopped') return { ...base, tone: 'red', title: `Research stopped: ${niche.name}`, body: `${job.problem || 'Something went wrong'}. Open it to try again.` }
  const top = job.best && `Best so far: ${job.best.city}, ${job.best.state} (${roomLabel(job.best.room)[0].toLowerCase()}).`
  return { ...base, tone: 'green', title: `Research ready: ${niche.name}`, body: [top, job.ideas && `${job.ideas} keyword ${job.ideas === 1 ? 'idea' : 'ideas'}.`, 'Open it to see cities and keywords.'].filter(Boolean).join(' ') }
}

// What the searches left this month mean for research. Level: none (not known), ok, low or out.
export function creditState({ connected, left, perMonth, problem } = {}) {
  if (connected === false) return { level: 'out', label: 'Not connected', text: 'Research needs a SerpApi key. Add it on the Rankings page.' }
  if (problem) return { level: 'none', label: 'Could not check', text: problem }
  if (left === undefined) return { level: 'none', label: 'Checking', text: 'Checking your searches…' }
  const niches = Math.floor(left / RESEARCH_SEARCHES)
  const more = 'You get more when your SerpApi month starts over, or with a bigger SerpApi plan.'
  if (!left) return { level: 'out', label: 'Out of searches', text: `Research can't run now. ${more}` }
  if (!niches) return { level: 'out', label: 'Almost out', text: `A new niche needs ${RESEARCH_SEARCHES} searches. ${more}` }
  const low = niches < 3 || left < perMonth / 10
  return { level: low ? 'low' : 'ok', label: low ? 'Running low' : 'Ready', text: `Enough to research ${niches === 1 ? 'one more niche' : `about ${niches} more niches`}. Rankings uses these too.` }
}

// The niches being researched, in order. They run one at a time, so the first is running and the rest wait.
export const lineOf = (now, niches) => Object.entries(now).map(([id, doing], place) => ({ id, name: niches.find((n) => n.id === id)?.name || 'A niche', place, text: place ? place === 1 ? 'Next in line' : `Number ${place} in line` : doing }))

// Gives up on an answer that never comes, or when the person stops it, so one stuck niche can't hold up the rest.
export const STEP_LIMIT = 45_000
export function within(work, signal, limit = STEP_LIMIT) {
  return new Promise((done, fail) => {
    const stop = () => fail(new Error('You stopped it'))
    if (signal.aborted) return stop()
    const timer = setTimeout(() => fail(new Error('It got no answer for too long')), limit)
    signal.addEventListener('abort', stop, { once: true })
    Promise.resolve(work).then(done, fail).finally(() => { clearTimeout(timer); signal.removeEventListener('abort', stop) })
  })
}

// The two rules every niche has to pass: people call for it, and the provider goes to the customer. The industry does not matter.
const SHOP = /\b(?:salon|restaurant|cafe|coffee|bakery|deli|brewery|winery|store|shop|boutique|gym|studio|museum|daycare|dentist|dental|hotel|spa|clinic|school|boarding|storage)\b/i
const GOES = /\b(?:mobile|in[- ]home|on[- ]?site|house call|repair|install\w*|removal|cleaning|roadside|towing|locksmith|pest|moving|movers|junk|haul\w*|delivery|deliver\w*|rentals?|plumb\w*|electric\w*|hvac|heating|water heater|sewer|drain|drywall|concrete|paving|flooring|cabinets?|tree|lawn|landscap\w*|sprinkler|pressure washing|detailing|handyman|porta potty|sandblasting|painting|chimney|gate|fence|roof\w*|conversion|adu|sitting|walking|notary)\b/i
export const goesToCustomer = (name) => /\bmobile\b|\bin[- ]home\b/i.test(name || '') ? 'yes' : SHOP.test(name || '') ? 'no' : GOES.test(name || '') ? 'yes' : 'unknown'

// What the owner already knows about the niche, next to the rules from their playbook.
export function nicheRules(niche) {
  const scored = (key) => niche.scores?.[key] || 0
  const answer = (good, bad) => good ? 'yes' : bad ? 'no' : 'unknown'
  return [
    ['Phone-driven', answer(scored('calls') >= 4 || (!scored('calls') && ['Emergency', 'Urgent'].includes(niche.urgency)), scored('calls') > 0 && scored('calls') < 3), 'From your Calls score, or how soon customers need it'],
    ['They come to the customer', goesToCustomer(niche.name), 'Guessed from the name. A niche where customers drive to a shop does not fit'],
    ['Customers can\'t put it off', answer(scored('need') >= 4 || niche.urgency === 'Emergency', scored('need') > 0 && scored('need') < 3), 'From your Need score'],
    ['Local businesses want the calls', answer(scored('partners') >= 4, scored('partners') > 0 && scored('partners') < 3), 'From your Partners score'],
    ['Simple rules', answer(scored('rules') >= 3, scored('rules') > 0 && scored('rules') < 3), 'From your Rules score'],
  ]
}

// What the site should do next for one keyword, from its place and what else Google shows.
export function nextSteps(k) {
  const seen = k.seen
  const steps = []
  if (k.checked && !k.page) steps.push(`Give “${k.keyword}” its own page, with the service and the city in the title and main heading.`)
  if (k.position > 10 && k.position <= 20) steps.push('Close to page 1. Add to this page, and link to it from your home page and related service pages.')
  if (k.position > 3 && k.position <= 10) steps.push('On page 1 already. A clearer title and a direct answer at the top can win more clicks.')
  if (k.position > 20) steps.push('Google knows this page but ranks it low. Add local detail, photos of real jobs and answers to the questions below.')
  if (seen?.questions?.length) steps.push(`Answer on the page: “${seen.questions[0]}”`)
  if (seen?.posts?.length) steps.push(`${seen.posts.join(' and ')} ${seen.posts.length === 1 ? 'is' : 'are'} on page 1. Post about this there and link to your site.`)
  if (k.features?.includes('Map pack') && !k.map) steps.push('Google shows a map here and you are not in it. That needs a Google Business Profile for this city.')
  return steps
}
// The biggest wins first: almost on page 1, then an open page one, then everything that is not ranking yet.
export const opportunity = (k) => !k.checked ? 0 : k.position && k.position <= 3 ? 1 : k.position > 10 && k.position <= 20 ? 100 - k.position : k.position && k.position <= 10 ? 70 - k.position : 30 + (k.seen?.room ?? 0) / 4
