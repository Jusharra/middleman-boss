// Names that say what people search for, such as "Columbus Foundation Repair", with the matching web address.
const tidy = (value) => String(value ?? '').replace(/\s+/g, ' ').trim()
const title = (value) => tidy(value).split(' ').map((word) => word ? word[0].toUpperCase() + word.slice(1) : '').join(' ')
const domainOf = (name) => `${name.normalize('NFKD').toLowerCase().replace(/&/g, 'and').replace(/[^a-z0-9]/g, '')}.com`

export function brandIdeas({ city, state, keyword }) {
  const place = title(city)
  const service = title(keyword)
  if (!place || !service) return []
  // "Water heater" on its own, for names such as "Columbia Water Heater Pros".
  const trade = service.replace(/\s+(?:repair|replacement|installation|removal|services?|control|rentals?|contractors?|company)$/i, '') || service
  const names = [
    [`${place} ${service}`, 'The exact search'],
    [`${place} ${trade} Pros`, 'City and service'],
    [`${service} of ${place}`, 'The exact search, turned around'],
    [`${place} ${trade} Co.`, 'City and service, like a local company'],
    ...(/^[a-z]{2}$/i.test(tidy(state)) ? [[`${place} ${service} ${tidy(state).toUpperCase()}`, 'The exact search with the state']] : []),
  ]
  const used = new Set()
  return names.map(([name, why]) => ({ name, why, domain: domainOf(name) })).filter(({ domain }) => domain.length <= 67 && !used.has(domain) && used.add(domain))
}
