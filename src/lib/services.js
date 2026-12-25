// The three labels, top to bottom: industry (Home Services), trade (Plumbing), service (Water Heater).
// They all come from the Niches table in Airtable, one row per service.
const unique = (list) => [...new Map(list.filter(Boolean).map((x) => [x.toLowerCase(), x])).values()].sort((a, b) => a.localeCompare(b))
const same = (a = '', b = '') => a.toLowerCase() === b.toLowerCase()

export const industriesOf = (niches) => unique(niches.map((n) => n.industry))
export const tradesOf = (niches, industry) => unique(niches.filter((n) => !industry || same(n.industry, industry)).map((n) => n.category))
export const servicesOf = (niches, { industry, trade }) => niches.filter((n) => (!industry || same(n.industry, industry)) && (!trade || same(n.category, trade))).sort((a, b) => a.name.localeCompare(b.name))

// Picking a lower label fills in the ones above it. Picking a higher one clears any below that no longer fit.
export function choose(niches, now, part) {
  if (part.industry === '') return { industry: '', trade: '', service: '' }
  if (part.trade === '') return { ...now, trade: '', service: '' }
  const next = { ...now, ...part }
  if ('service' in part && part.service) {
    const n = niches.find((x) => same(x.name, part.service) && (!now.trade || same(x.category, now.trade))) || niches.find((x) => same(x.name, part.service))
    return n ? { industry: n.industry, trade: n.category, service: n.name } : next
  }
  if (part.trade) next.industry = niches.find((x) => same(x.category, part.trade) && (!now.industry || same(x.industry, now.industry)))?.industry || next.industry
  if ('industry' in part && next.trade && !tradesOf(niches, next.industry).some((t) => same(t, next.trade))) next.trade = ''
  if (next.service && !servicesOf(niches, next).some((n) => same(n.name, next.service))) next.service = ''
  return next
}

export const fits = (x, f) => (!f.industry || same(x.industry, f.industry)) && (!f.trade || same(x.trade, f.trade)) && (!f.service || x.services.some((s) => same(s, f.service)))

export const labelOf = (p) => [p.trade || p.industry, p.services.join(', ')].filter(Boolean).join(': ')
// The most exact label there is, for use in a sentence.
export const topicOf = (p) => p.services[0] || p.trade || ''

const plain = (s) => String(s || '').toLowerCase().replace(/[^a-z]/g, '')
const stems = (s) => String(s || '').toLowerCase().split(/[^a-z]+/).filter((w) => w.length > 4).map((w) => w.slice(0, 5))
// Finds the labels for words from an import, like "Water Heater", "Plumber" or "Construction Leads".
export function sortOut(niches, words) {
  const blank = { industry: '', trade: '', serviceIds: [], services: [] }
  const from = (n, depth) => ({ industry: n.industry, trade: depth > 1 ? n.category : '', serviceIds: depth > 2 ? [n.id] : [], services: depth > 2 ? [n.name] : [] })
  const texts = words.filter(Boolean)
  const has = (t, label) => label && plain(t).includes(plain(label))
  const tests = [
    [3, (t, n) => has(t, n.name)],
    [2, (t, n) => has(t, n.category)],
    [2, (t, n) => stems(t).some((s) => stems(n.category).includes(s))],
    [1, (t, n) => has(t, n.industry)],
  ]
  for (const [depth, test] of tests) {
    for (const t of texts) {
      const n = niches.find((x) => test(t, x))
      if (n) return from(n, depth)
    }
  }
  return blank
}
