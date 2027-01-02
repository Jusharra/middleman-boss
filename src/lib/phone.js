// Joins what CallFire knows (numbers, call settings, calls) with what Airtable knows (site, city, partner).
export const digits = (n) => String(n || '').replace(/\D/g, '').slice(-10)

// Whose call it was. `sure` means HQ knows the partner already had the number then, which a page for partners needs.
export function ownerAt({ id, from }, date) {
  const before = from && Date.parse(date) < Date.parse(from)
  return { partnerId: before ? '' : id, sure: Boolean(id && from && !before) }
}

export function withPhone(data, phone) {
  if (!phone?.numbers) return data
  // Calls already saved in Airtable (during a free trial) stay as the Airtable copy.
  const logged = new Set(data.calls.map((c) => c.callId).filter(Boolean))
  const fresh = phone.calls.filter((c) => !logged.has(c.id))
  const line = Object.fromEntries(phone.numbers.map((n) => [digits(n.number), n]))
  const known = Object.fromEntries(data.numbers.map((n) => [digits(n.number), n]))
  const count = {}
  for (const c of fresh) count[digits(c.tracking)] = (count[digits(c.tracking)] || 0) + 1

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
  const calls = fresh.map((c) => {
    const n = known[digits(c.tracking)]
    return { ...c, site: n?.site || '', campaign: n?.campaign || '', city: n?.city || line[digits(c.tracking)]?.city || '', outcome: '', job: false, numberId: n?.id, ...ownerAt({ id: n?.partnerId, from: n?.since }, c.date) }
  })
  return { ...data, numbers, calls: [...data.calls, ...calls].sort((a, b) => b.date.localeCompare(a.date)) }
}
