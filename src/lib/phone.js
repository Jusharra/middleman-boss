// Joins what CallFire knows (numbers, call settings, calls) with what Airtable knows (site, city, partner).
export const digits = (n) => String(n || '').replace(/\D/g, '').slice(-10)

export function withPhone(data, phone) {
  if (!phone?.numbers) return data
  const line = Object.fromEntries(phone.numbers.map((n) => [digits(n.number), n]))
  const known = Object.fromEntries(data.numbers.map((n) => [digits(n.number), n]))
  const count = {}
  for (const c of phone.calls) count[digits(c.tracking)] = (count[digits(c.tracking)] || 0) + 1

  const numbers = [
    ...data.numbers.map((n) => {
      const key = digits(n.number)
      return line[key] ? { ...n, callfire: line[key], calls: n.calls + (count[key] || 0) } : n
    }),
    ...phone.numbers.filter((n) => !known[digits(n.number)]).map((n) => ({
      id: `cf-${digits(n.number)}`,
      number: n.number,
      siteId: '',
      site: '',
      city: n.city,
      partnerId: '',
      partner: '',
      forwardTo: n.forwardTo.join(', '),
      whisper: '',
      status: 'In CallFire',
      calls: count[digits(n.number)] || 0,
      callfire: n,
    })),
  ]
  const calls = phone.calls.map((c) => {
    const n = known[digits(c.tracking)]
    return { ...c, site: n?.site || '', city: n?.city || line[digits(c.tracking)]?.city || '', outcome: '', job: false, numberId: n?.id, partnerId: n?.partnerId }
  })
  return { ...data, numbers, calls: [...data.calls, ...calls].sort((a, b) => b.date.localeCompare(a.date)) }
}
