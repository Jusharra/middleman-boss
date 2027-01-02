// Reads a keyword's rank checks. Position 1 is the top of Google. A check that did not find the site has no position.
export const DEPTH = 30
export const PER_KEYWORD = 3
export const EVERY_DAYS = 7
export const MAX_ADD = 20

const dayNumber = (d) => Date.parse(d) / 86_400_000
const place = (h) => h?.position || DEPTH + 1

// Whole days from a saved date to today, both like 2026-12-25.
export const daysSince = (date, today) => (date ? dayNumber(today) - dayNumber(date) : Infinity)
export const isDue = (k, today) => Boolean(k.siteId) && !k.problem && daysSince(k.checked, today) >= EVERY_DAYS

// Places gained since the check before. Up is positive. Leaving or entering the first 30 counts from place 31.
export function moved(k) {
  const [before, now] = k.history.slice(-2)
  return now ? place(before) - place(now) : 0
}
// Places gained compared with the last check that is at least 4 weeks old. Null until there is one.
export function movedMonth(k) {
  const now = k.history.at(-1)
  const old = now && k.history.filter((h) => daysSince(h.date, now.date) >= 28).at(-1)
  return old ? place(old) - place(now) : null
}

export const VIEWS = {
  all: ['All', () => true],
  up: ['Moving up', (k) => moved(k) > 0],
  down: ['Dropped', (k) => moved(k) < 0],
  close: ['Close to page 1', (k) => k.position > 10 && k.position <= 20],
  lost: [`Not in top ${DEPTH}`, (k) => Boolean(k.checked) && !k.position],
}

export const placeName = (k) => (k.position ? `#${k.position}` : k.checked ? `Not in top ${DEPTH}` : 'Not checked yet')
export const placeTone = (k) => (!k.checked ? 'gray' : !k.position || k.position > 20 ? 'red' : k.position <= 10 ? 'green' : 'gold')

// Which websites need SEO work, and why.
export function siteHealth(keywords) {
  const done = keywords.filter((k) => k.checked)
  const page1 = done.filter((k) => k.position && k.position <= 10).length
  const up = done.filter(VIEWS.up[1]).length
  const down = done.filter(VIEWS.down[1]).length
  const base = { total: keywords.length, checked: done.length, page1, up, down }
  if (!done.length) return { ...base, tone: 'gray', label: 'Not checked yet', why: '' }
  if (!page1) return { ...base, tone: 'red', label: 'Needs SEO work', why: 'None of its keywords are on page 1.' }
  if (down > up) return { ...base, tone: 'red', label: 'Needs SEO work', why: 'More keywords dropped than moved up.' }
  if (page1 * 2 < done.length) return { ...base, tone: 'gold', label: 'Getting there', why: 'Less than half of its keywords are on page 1.' }
  return { ...base, tone: 'green', label: 'Doing well', why: 'At least half of its keywords are on page 1.' }
}

const STATES = Object.fromEntries('AL:Alabama,AK:Alaska,AZ:Arizona,AR:Arkansas,CA:California,CO:Colorado,CT:Connecticut,DE:Delaware,DC:District of Columbia,FL:Florida,GA:Georgia,HI:Hawaii,ID:Idaho,IL:Illinois,IN:Indiana,IA:Iowa,KS:Kansas,KY:Kentucky,LA:Louisiana,ME:Maine,MD:Maryland,MA:Massachusetts,MI:Michigan,MN:Minnesota,MS:Mississippi,MO:Missouri,MT:Montana,NE:Nebraska,NV:Nevada,NH:New Hampshire,NJ:New Jersey,NM:New Mexico,NY:New York,NC:North Carolina,ND:North Dakota,OH:Ohio,OK:Oklahoma,OR:Oregon,PA:Pennsylvania,RI:Rhode Island,SC:South Carolina,SD:South Dakota,TN:Tennessee,TX:Texas,UT:Utah,VT:Vermont,VA:Virginia,WA:Washington,WV:West Virginia,WI:Wisconsin,WY:Wyoming'.split(',').map((s) => s.split(':')))

export const stateCode = (name) => Object.keys(STATES).find((code) => STATES[code].toLowerCase() === String(name ?? '').trim().toLowerCase()) || ''

export const stateName = (code) => STATES[String(code ?? '').toUpperCase()] || ''

// "Fresno, CA" or "fresno california" -> { city: 'Fresno, CA', location: 'Fresno, California, United States' }, or null.
export function cityOf(typed) {
  const words = String(typed ?? '').trim().replace(/\s+/g, ' ').slice(0, 100)
  for (const [code, name] of Object.entries(STATES)) {
    const m = words.match(new RegExp(`^([a-z][a-z .'-]*?)(?:, ?| )(?:${code}|${name})$`, 'i'))
    if (!m || (name === 'Virginia' && /\bwest$/i.test(m[1]))) continue
    const city = m[1].replace(/(^|[ -])[a-z]/g, (c) => c.toUpperCase())
    return { city: `${city}, ${code}`, location: `${city}, ${name}, United States` }
  }
  return null
}

// One keyword per line (or separated by commas), without repeats.
export const keywordLines = (typed) => {
  const seen = new Set()
  return String(typed ?? '').split(/[\n,]/).map((s) => s.trim().replace(/\s+/g, ' ').slice(0, 120)).filter((s) => s && !seen.has(s.toLowerCase()) && seen.add(s.toLowerCase()))
}

// How many more keywords a plan can check every week, with up to 5 weekly checks in a month.
export const mostSearches = (count) => count * PER_KEYWORD * Math.ceil(30 / EVERY_DAYS)
export const roomFor = (count, perMonth) => perMonth ? Math.max(0, Math.floor((perMonth - mostSearches(count)) / mostSearches(1))) : null
