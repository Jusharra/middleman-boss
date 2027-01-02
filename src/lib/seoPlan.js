// The plan for each keyword: which page should rank for it, what that page is missing next to Google's page one,
// where else to post, and whether earlier changes moved the ranking. Everything here comes from pages HQ really read.
import { host, serviceWords, words } from './research.js'
import { cityOf, stateName } from './rankings.js'

export const PAGES_WANTED = 30
const MIN_WORDS = 300
const asked = new Set('how much do does is it to what why can you i should my are be will who when which would did has have if or your with on at from that this there'.split(' '))
const hasAll = (have, wanted) => wanted.length > 0 && wanted.every((word) => have.has(word))
const stems = (...texts) => new Set(texts.flat().flatMap((text) => words(text)))
const capital = (text) => text.replace(/(^|[ -])[a-z]/g, (letter) => letter.toUpperCase())
const first = (text) => text.charAt(0).toUpperCase() + text.slice(1)
export const plainPath = (path) => String(path || '').replace(/index\.html?$|\.html?$|\/+$/g, '') || '/'
const headings = (page) => [...page.h1, ...page.h2, ...page.h3]
const placeOf = (k) => { const where = cityOf(k.city)?.city || ''; return { city: where.slice(0, -4), state: where.slice(-2) } }

// The page Google already shows, or else the page that is clearly about this service and city.
export function pageFor(k, pages) {
  const shown = k.page && pages.find((page) => plainPath(page.path) === plainPath(new URL(k.page).pathname))
  if (shown) return { page: shown, exact: true }
  const { city, state } = placeOf(k)
  const service = serviceWords(k.keyword, city, state)
  const town = words(city)
  const scored = pages.map((page) => {
    const have = stems(page.title, page.h1, page.path)
    const about = service.length ? service.filter((word) => have.has(word)).length / service.length : 0
    const local = hasAll(have, town)
    // A page with the service in its address, and fewer other subjects in its name, is closer to this one search.
    const other = new Set(words(`${page.path} ${page.h1[0] || ''}`).filter((word) => !service.includes(word) && !town.includes(word) && !words(state).includes(word)))
    return { page, about, local, score: about * 3 + (local ? 1.5 : 0) + (hasAll(stems(page.path), service) ? 0.5 : 0) - other.size * 0.1 }
  }).filter((item) => item.about === 1).sort((a, b) => b.score - a.score)
  return scored.length ? { page: scored[0].page, exact: scored[0].local } : { page: null, exact: false }
}

const answers = (page, question) => {
  const wanted = words(question).filter((word) => !asked.has(word))
  return wanted.length > 0 && [...headings(page), ...page.asks].some((line) => { const have = stems(line); return wanted.filter((word) => have.has(word)).length >= wanted.length * 0.75 })
}

// "Roadside assistance" with the city and "near me" taken off, so it can be compared with headings.
const subject = (text, { city, state }) => serviceWords(text, city, state).filter((word) => !asked.has(word))

export const visible = (page, hosts) => {
  if (page.noindex) return 'This page tells Google not to show it. Take the “noindex” line out.'
  if (!page.canonical) return ''
  let real
  try { real = new URL(page.canonical) } catch { return '' }
  if (!hosts.includes(real.hostname.replace(/^www\./, '').toLowerCase())) return `This page tells Google its real address is ${real.hostname}. That can keep it out of the results, so change it to the address you use.`
  return plainPath(real.pathname) === plainPath(page.path) ? '' : `This page tells Google to show ${real.pathname} instead of itself.`
}

// Every check: what it is, whether it is fine, what to do, and how much it counts.
function checksFor(k, page, site, rivals) {
  const { city, state } = placeOf(k)
  const service = serviceWords(k.keyword, city, state)
  const name = capital(k.keyword)
  const has = (texts) => hasAll(stems(texts), service)
  const local = (texts) => hasAll(stems(texts), words(city))
  const links = site.pages.filter((other) => other.path !== page.path && other.links.includes(plainPath(page.path))).length
  const goal = Math.min(1500, Math.max(MIN_WORDS, Math.round((rivals?.words || 0) * 0.8 / 50) * 50))
  const hidden = visible(page, site.hosts)
  const questions = k.seen?.questions || []
  const open = questions.filter((text) => !answers(page, text))
  const terms = rivals?.terms || []
  const used = terms.filter(({ text }) => hasAll(stems(page.text), words(text))).length
  return [
    ['reach', 'Google is allowed to show this page', !hidden, hidden, 4],
    ['words', 'The title says what people search', has(page.title), `Put “${name}” in the title.`, 3],
    ['words', 'The title names the city', local(page.title), `Add ${city} to the title.`, 3],
    ['words', 'The main heading (H1) matches the search', has(page.h1) && local(page.h1), page.h1.length ? `The main heading is “${page.h1[0].slice(0, 90)}”. Put the service and ${city} in it.` : `Add one main heading with the service and ${city}.`, 3],
    ['words', 'The smaller headings (H2, H3) cover the subject', page.h2.length + page.h3.length >= 4 && has([...page.h2, ...page.h3]), 'Add sections with their own headings, and name the service in at least one.', 2],
    ['depth', `It says enough (${page.words.toLocaleString()} words)`, page.words >= goal, rivals?.words ? `Aim for about ${goal.toLocaleString()} useful words. Pages on page one have about ${rivals.words.toLocaleString()}.` : `Aim for at least ${goal} useful words.`, 2],
    ...(questions.length ? [['depth', `It answers what people ask (${questions.length - open.length} of ${questions.length})`, open.length <= questions.length / 2, `Add an answer to “${open[0]}”`, 2]] : []),
    ...(terms.length >= 5 ? [['depth', `It uses the words page one uses (${used} of ${terms.length})`, used >= terms.length / 2, 'Cover the subjects listed below, where they are true for your service.', 2]] : []),
    ['links', `Your other pages link to it (${links})`, links >= Math.min(3, site.pages.length - 1), 'Link to it from your home page and from related service and city pages.', 2],
    ['links', 'It tells Google what kind of business this is', page.schema.length > 0, 'Add business details in the page code (schema).', 1],
    ['human', 'It shows photos, and says what they show', page.images > 0 && page.bare <= page.images / 2, page.images ? 'Describe your photos in words, like “flat tire change in Fresno”.' : 'Add real photos of your jobs, with a few words on each.', 1],
    ['human', 'Customers can tap to call', page.tel, 'Add a phone number people can tap.', 2],
  ].map(([group, label, ok, fix, weight]) => ({ group, label, ok: Boolean(ok), fix, weight }))
}

// Places that take anyone's post. The ones already on page one for this search come first.
const HOW = {
  YouTube: ['a short video', 'Show a real job on your phone. Put the service and city in the title, and your page\'s link in the first line below the video.'],
  Reddit: ['a helpful answer', 'Find someone asking this, answer it fully, and say you work with a local business. Many groups remove links, so read their rules first.'],
  Quora: ['a helpful answer', 'Answer the question fully, then link to your page for the details.'],
  Medium: ['an article', 'Write a new article, not a copy of your page. Link to your page once.'],
  LinkedIn: ['an article', 'Post it as an article from your business page, with one link to your page.'],
  Facebook: ['a post on your business page', 'Share a real job with photos, the city and your page\'s link.'],
  Instagram: ['a post', 'Share a real job, and name the service and city in the caption.'],
  TikTok: ['a short video', 'Show a real job, and say the service and city out loud and in the caption.'],
  Pinterest: ['a before and after photo', 'Link the photo to your page.'],
}
export const PLACES = Object.keys(HOW)
function postsFor(k, done = {}) {
  const now = k.seen?.posts || []
  const extra = [...(k.features.includes('Videos') ? ['YouTube'] : []), ...(k.features.includes('Forums') ? ['Reddit', 'Quora'] : [])]
  const places = [...new Set([...now, ...extra, ...Object.keys(done), 'YouTube', 'Medium', 'LinkedIn'])].filter((name) => HOW[name])
    .filter((name, index) => done[name] || index < Math.max(4, now.length))
  const { city, state } = placeOf(k)
  const service = first(serviceText(k.keyword, city, state))
  const questions = k.seen?.questions || []
  return places.map((place, index) => ({
    place, kind: HOW[place][0], how: HOW[place][1], done: done[place] || null,
    why: now.includes(place) ? 'On page one for this search now' : extra.includes(place) ? `Google shows ${place === 'YouTube' ? 'videos' : 'forum answers'} for this search` : 'Often ranks before a new website does',
    title: questions.length ? questions[index % questions.length] : `${service} in ${city}: what to know before you call`,
  }))
}
// Directories on page one where a business can have its own listing.
const LISTS = { yelp: 'Yelp', angi: 'Angi', thumbtack: 'Thumbtack', bbb: 'BBB', yellowpages: 'Yellow Pages', houzz: 'Houzz', porch: 'Porch', nextdoor: 'Nextdoor', mapquest: 'MapQuest', buildzoom: 'BuildZoom', manta: 'Manta', superpages: 'Superpages', chamberofcommerce: 'Chamber of Commerce', birdeye: 'Birdeye', networx: 'Networx' }
const listsFor = (k) => [...new Set((k.seen?.results || []).filter((item) => item.kind === 'directory').map((item) => LISTS[item.site.split('.').at(-2)]).filter(Boolean))]

// The keyword as typed, without its city and state.
export function serviceText(keyword, city, state) {
  const drop = [city, stateName(state)].filter(Boolean).map((text) => text.replace(/[.*+?^${}()|[\]\\]/g, '\\$&'))
  const text = drop.reduce((left, name) => left.replace(new RegExp(`\\b${name}\\b`, 'ig'), ' '), keyword).replace(new RegExp(`[\\s,]+${state}\\s*$`, 'i'), ' ')
  return text.replace(/\b(?:near me|in)\s*$/i, '').replace(/[\s,]+/g, ' ').trim() || keyword
}

// Words to start from, made of the search itself and what Google shows with it.
function briefFor(k, missing) {
  const { city, state } = placeOf(k)
  const service = capital(serviceText(k.keyword, city, state))
  return {
    title: [`${service} in ${city}, ${state} | ${k.site}`, `${service} in ${city}, ${state}`].find((text) => text.length <= 60) || `${service} ${city}`,
    h1: `${service} in ${city}, ${state}`,
    h2: [...new Set(missing.topics.slice(0, 4).map((text) => first(serviceText(text, city, state))))],
    questions: missing.questions,
  }
}

// What happened to the ranking after each change. Google often takes weeks, so a move is shown next to the change, not credited to it.
export function effects(k, path, changes, posts = {}) {
  const list = [
    ...changes.filter((item) => path && plainPath(item.path) === plainPath(path)).map((item) => ({ date: item.date, what: item.what })),
    ...Object.entries(posts).map(([place, item]) => ({ date: item.date, what: `Posted on ${place}`, url: item.url })),
  ]
  return list.sort((a, b) => b.date.localeCompare(a.date)).slice(0, 12).map((item) => {
    const before = k.history.filter((check) => check.date <= item.date).at(-1)
    const after = k.history.filter((check) => check.date > item.date).at(-1)
    return { ...item, before: before ? before.position : undefined, after: after ? after.position : undefined }
  })
}

export function planFor(k, site, notes) {
  const where = placeOf(k)
  const posts = postsFor(k, notes?.posts)
  const base = { posts, lists: listsFor(k), rivals: notes?.rivals ? { at: notes.rivals.at, words: notes.rivals.words, pages: notes.rivals.pages } : null }
  if (!site?.pages?.length) return { ...base, page: null, read: false, checks: [], score: null, missing: { questions: [], topics: [], terms: [] }, effects: effects(k, '', [], notes?.posts) }
  const { page, exact } = pageFor(k, site.pages)
  const missing = {
    questions: (k.seen?.questions || []).filter((text) => !page || !answers(page, text)),
    topics: (k.seen?.related || []).filter((text) => { const wanted = subject(text, where); return wanted.length > 0 && !site.pages.some((item) => hasAll(stems(item.title, headings(item)), wanted)) }),
    terms: (notes?.rivals?.terms || []).filter(({ text }) => !page || !hasAll(stems(page.text), words(text))).slice(0, 15),
  }
  const checks = page ? checksFor(k, page, site, notes?.rivals) : []
  const total = checks.reduce((sum, item) => sum + item.weight, 0)
  return {
    ...base, read: true, page: page && { path: page.path, title: page.title, words: page.words, exact }, checks, missing, brief: briefFor(k, missing),
    score: page ? Math.round(checks.filter((item) => item.ok).reduce((sum, item) => sum + item.weight, 0) / total * 100) : 0,
    effects: effects(k, page?.path, site.changes || [], notes?.posts),
  }
}

// The few things to do first, in order.
export function movesFor(k) {
  const { plan } = k
  if (!k.checked || !plan?.read) return []
  const list = []
  if (!plan.page) list.push(`Make a page for “${k.keyword}”. No page on your website is about it yet.`)
  else {
    const [hidden] = plan.checks.filter((item) => item.group === 'reach' && !item.ok)
    if (hidden) list.push(hidden.fix)
    if (!plan.page.exact) list.push(`Make a page just for ${placeOf(k).city}. The closest page now is ${plan.page.path}, and it doesn't name the city.`)
    list.push(...plan.checks.filter((item) => !item.ok && item.group !== 'reach').sort((a, b) => b.weight - a.weight).map((item) => item.fix))
  }
  // A good page alone is often not enough for a new website, and the owner should know what is left.
  if (plan.score >= 80 && plan.page?.exact && (!k.position || k.position > 20)) list.push('This page is set up well. What it lacks now is trust from outside: posts on bigger websites, directory listings, and links from local businesses.')
  const post = plan.posts.find((item) => !item.done && item.why.startsWith('On page one'))
  if (post) list.push(`${post.place} is on page one for this search. Publish ${post.kind} there and link to your page.`)
  if (k.features.includes('Map pack') && !k.map) list.push('Google shows a map here and you are not in it. That needs a Google Business Profile for this city.')
  if (!list.length) list.push(k.position && k.position <= 10 ? 'This page is in good shape. Keep adding real photos and reviews.' : 'This page is in good shape. Posts on bigger websites and links from local businesses can move it up.')
  return list
}

// The whole website at once: does Google see it as the expert on this one subject?
export function siteView(site, keywords) {
  if (!site?.pages?.length) return null
  const { pages } = site
  const into = (page) => pages.some((other) => other.path !== page.path && (other.links.includes(plainPath(page.path)) || other.menu.includes(plainPath(page.path))))
  const same = Object.values(pages.reduce((all, page) => { (all[page.title.toLowerCase()] ||= []).push(page.path); return all }, {})).filter((list) => list.length > 1)
  const service = new Set(keywords.flatMap((k) => { const { city, state } = placeOf(k); return serviceWords(k.keyword, city, state) }))
  const hidden = pages.filter((page) => visible(page, site.hosts))
  const thin = pages.filter((page) => page.words < MIN_WORDS && !/contact|terms|privacy|thank|locations?\/?$|services?\/?$/i.test(page.path))
  const guides = pages.filter((page) => /guide|blog|article|faq|how-|cost/i.test(page.path) || /\?$/.test(page.h1[0] || ''))
  const alone = pages.filter((page) => page.path !== '/' && !into(page))
  const name = site.hosts[0]?.split('.')[0].replace(/-/g, '') || ''
  const list = (items) => items.slice(0, 3).map((page) => page.path).join(', ') + (items.length > 3 ? ` and ${items.length - 3} more` : '')
  return {
    at: site.at, pages: pages.length, capped: Boolean(site.more),
    checks: [
      { label: 'Google is allowed to show every page', ok: !hidden.length, fix: hidden.length ? `${hidden.length} of ${pages.length} pages point Google somewhere else or hide themselves. ${visible(hidden[0], site.hosts)}` : '' },
      { label: `Enough pages to look like the expert (${pages.length}${site.more ? ' or more' : ''} of ${PAGES_WANTED})`, ok: pages.length >= PAGES_WANTED, fix: pages.length < PAGES_WANTED ? `Add ${PAGES_WANTED - pages.length} more service and city pages.` : '' },
      { label: `Guides that answer longer questions (${guides.length})`, ok: guides.length >= 3, fix: 'Write at least 3 guides, such as what it costs and when to call.' },
      { label: 'Every page has its own title', ok: !same.length, fix: same.length ? `${same[0].length} pages share one title: ${same[0].slice(0, 3).join(', ')}.` : '' },
      { label: 'Every page says enough', ok: !thin.length, fix: thin.length ? `${thin.length} ${thin.length === 1 ? 'page has' : 'pages have'} under ${MIN_WORDS} words: ${list(thin)}.` : '' },
      { label: 'Every page is linked from another page', ok: !alone.length, fix: alone.length ? `Nothing links to ${list(alone)}.` : '' },
      { label: 'The web address says what you do', ok: [...service].some((word) => word.length > 3 && name.includes(word)), fix: 'When you buy a new address, one with the service in it (and the city, for a one-city site) is easier to recognize.' },
    ],
    changes: (site.changes || []).slice(0, 8),
  }
}

// Keywords worth tracking next: researched in Campaigns, already a page on the website, or shown by Google with the ones tracked now.
const GENERIC = /^(?:services?|locations?|about|contact|terms|privacy|faq|guides?|blog|articles?|gallery|reviews|quote|thank.*)$/
export function targetsFor(site, keywords, researches = []) {
  const found = []
  const key = (text, city) => `${serviceWords(text, city.slice(0, -4), city.slice(-2)).sort().join(' ')}|${city}`
  const taken = new Set(keywords.map((k) => key(k.keyword, k.city)))
  const add = (text, city, why, room = null, points = 0) => {
    const where = cityOf(city)?.city
    const service = where && serviceText(text.toLowerCase(), where.slice(0, -4), where.slice(-2))
    if (!service || service.length > 80) return
    const keyword = `${service} ${where.slice(0, -4)} ${where.slice(-2)}`
    const id = key(keyword, where)
    if (taken.has(id) || id.startsWith('|')) return
    taken.add(id)
    // Searches from people ready to call come first.
    const ready = /\b(?:emergency|repair|replacement|24|same day|near)\b/.test(service) ? 5 : /\b(?:maintenance|diy|jobs?|salary|how)\b/.test(service) ? -5 : 0
    found.push({ keyword, city: where, why, room, points: points + ready + (room ?? 0) - found.filter((item) => item.city === where && item.why === why).length * 0.5 })
  }
  const cities = [...new Set(keywords.map((k) => k.city).filter(Boolean))]
  const pages = site?.pages || []
  const core = new Set(keywords.flatMap((k) => { const { city, state } = placeOf(k); return serviceWords(k.keyword, city, state) }))
  const onTopic = (text) => words(text).some((word) => core.has(word))
  const onSite = []
  for (const page of pages) {
    const parts = plainPath(page.path).slice(1).split('/')
    const town = /^(.+)-([a-z]{2})$/.exec(parts[0])
    const where = town && cityOf(`${town[1].replace(/-/g, ' ')}, ${town[2]}`)?.city
    if (where) { if (!cities.includes(where)) cities.push(where); if (parts[1] && !GENERIC.test(parts[1])) onSite.push([parts[1], where]) }
  }
  for (const research of researches) for (const item of [...Object.values(research.checks || {})].sort((a, b) => b.room - a.room)) if (cities.includes(`${item.city}, ${item.state}`)) add(item.keyword, `${item.city}, ${item.state}`, 'From your Campaigns research', item.room, 100)
  for (const [slug, where] of onSite) add(slug.replace(/-/g, ' '), where, 'You already have a page for this', null, 60)
  for (const k of keywords) for (const text of k.seen?.related || []) if (onTopic(text)) add(text, k.city, `Google shows it with “${k.keyword}”`, null, 45)
  for (const research of researches) for (const text of (research.ideas || []).slice(0, 5)) for (const city of cities.slice(0, 2)) add(text, city, 'Idea from your Campaigns research', null, 30)
  return found.sort((a, b) => b.points - a.points).slice(0, 8).map(({ points, ...item }) => item)
}

// What is different since HQ last read the website.
export function changesBetween(before, after, date) {
  if (!before?.length) return []
  const old = new Map(before.map((page) => [page.path, page]))
  return after.flatMap((page) => {
    const was = old.get(page.path)
    if (!was) return [{ date, path: page.path, what: 'New page' }]
    const grew = page.words - was.words
    const answered = page.asks.length - was.asks.length
    return [
      was.title !== page.title && `New title: “${page.title}”`,
      was.h1[0] !== page.h1[0] && page.h1[0] && `New main heading: “${page.h1[0]}”`,
      Math.abs(grew) >= 60 && `${Math.abs(grew).toLocaleString()} words ${grew > 0 ? 'added' : 'taken out'}`,
      answered > 0 && `${answered} more ${answered === 1 ? 'question' : 'questions'} answered`,
      page.images > was.images && `${page.images - was.images} more ${page.images - was.images === 1 ? 'photo' : 'photos'}`,
      (was.noindex || was.canonical) !== (page.noindex || page.canonical) && 'Changed what it tells Google about its address',
    ].filter(Boolean).map((what) => ({ date, path: page.path, what }))
  })
}

// Words that several page one businesses use. `texts` is one text per website.
const common = new Set('about above after again also another any around because been before being best below both call came come contact could each even every first free from full get give good great hand have help here home house into just keep know last less like line local look made make many more most much must need never next only other over page people phone place please privacy policy quote read ready real right rights reserved same service services should site skip some such sure take team terms than them then these they thing this those through time today under until very want website week well were what when where which while will with within without work would year years your email click menu learn view open close back main content review reviews rated star google facebook company business customer customers us our we you ca tx mo ks the and for not are was all can out new how who why its it is in on of to at by or an as be do if so no up my me'.split(' '))
export function sharedTerms(texts, { keyword, city, state }) {
  const skip = new Set([...words(keyword), ...words(city), ...words(state), ...words(stateName(state))])
  const counts = new Map()
  for (const text of texts) {
    const list = text.toLowerCase().replace(/[’']/g, '').match(/[a-z]+|[^a-z\s]+/g) || []
    const mine = new Set()
    const use = (word) => /^[a-z]{3,}$/.test(word || '') && !common.has(word)
    list.forEach((word, index) => {
      if (!use(word)) return
      if (word.length > 4 && !words(word).every((stem) => skip.has(stem))) mine.add(word)
      const next = list[index + 1]
      if (use(next) && word !== next && !(words(word).every((stem) => skip.has(stem)) && words(next).every((stem) => skip.has(stem))) && ![word, next].some((item) => words(city).includes(item))) mine.add(`${word} ${next}`)
    })
    for (const term of mine) counts.set(term, (counts.get(term) || 0) + 1)
  }
  const need = Math.max(2, Math.ceil(texts.length / 2))
  const kept = [...counts].filter(([, count]) => count >= need).sort((a, b) => b[1] - a[1] || b[0].split(' ').length - a[0].split(' ').length || b[0].length - a[0].length)
  // Two-word terms say more, so a single word inside one is left out, and so is its plural.
  const out = []
  for (const [text, sites] of kept) { const mine = words(text); if (mine.length && !out.some((item) => mine.every((word) => words(item.text).includes(word)))) out.push({ text, sites }) }
  return out.slice(0, 40)
}

// Puts it all together, for the live page and for the sample data.
export function withPlans(keywords, { sites = {}, notes = {}, research = {} }) {
  const full = keywords.map((k) => ({ ...k, plan: k.siteId ? planFor(k, sites[k.siteId], notes[k.id]) : null }))
  const ids = [...new Set(keywords.map((k) => k.siteId).filter(Boolean))]
  return {
    keywords: full,
    sites: Object.fromEntries(ids.map((id) => {
      const mine = keywords.filter((k) => k.siteId === id)
      return [id, { at: sites[id]?.at || '', problem: sites[id]?.problem || '', view: siteView(sites[id], mine), targets: targetsFor(sites[id], mine, research[id]) }]
    })),
  }
}
