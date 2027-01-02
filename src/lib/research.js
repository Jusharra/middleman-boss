// Turns what Google shows into a plain answer: is there room on page one for a new site, and where else could it show up?
import { slugify } from './siteGenerator.js'

const DIRECTORIES = /(?:^|\.)(?:yelp|angi|angieslist|homeadvisor|thumbtack|bbb|yellowpages|mapquest|houzz|porch|homeguide|networx|expertise|threebestrated|birdeye|manta|superpages|chamberofcommerce|forbes|bobvila|thisoldhouse|consumeraffairs|trustpilot|indeed|ziprecruiter|nextdoor|groupon|buildzoom|fixr|homedepot|lowes|todayshomeowner|usnews)\.[a-z.]+$/i
// Sites where anyone can post, so an article or a video there can rank before a new website does.
const POSTING = { youtube: 'YouTube', reddit: 'Reddit', quora: 'Quora', medium: 'Medium', linkedin: 'LinkedIn', facebook: 'Facebook', instagram: 'Instagram', tiktok: 'TikTok', pinterest: 'Pinterest' }
const filler = new Set(['in', 'near', 'me', 'the', 'and', 'for', 'of', 'a', 'best', 'service', 'services', 'company', 'companies'])
const words = (text) => slugify(text).split('-').filter((word) => word && !filler.has(word)).map((word) => word.replace(/s$/, ''))
const host = (link) => { try { return new URL(link).hostname.replace(/^www\./, '').toLowerCase() } catch { return '' } }

export function readResult({ title = '', link = '' }, { keyword, city }) {
  const site = host(link)
  const post = Object.keys(POSTING).find((name) => new RegExp(`(?:^|\\.)${name}\\.com$`).test(site))
  const have = new Set(words(title))
  const service = words(keyword).filter((word) => !words(city).includes(word))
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
  const results = (page.organic_results || []).slice(0, 10).map((item) => readResult(item, { keyword, city }))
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

// What the owner already knows about the niche, next to the rules from their playbook.
export function nicheRules(niche) {
  const scored = (key) => niche.scores?.[key] || 0
  const answer = (good, bad) => good ? 'yes' : bad ? 'no' : 'unknown'
  return [
    ['Phone-driven', answer(scored('calls') >= 4 || (!scored('calls') && ['Emergency', 'Urgent'].includes(niche.urgency)), scored('calls') > 0 && scored('calls') < 3), 'From your Calls score, or how soon customers need it'],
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
