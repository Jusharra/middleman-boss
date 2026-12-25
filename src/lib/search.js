import { stageName } from './partners'

const index = ({ leads, clients, partners, websites, numbers, calls }) => [
  ...leads.map((l) => ({ id: l.id, type: 'Lead', label: l.name, sub: `${l.service}, ${l.city}`, to: `/leads?show=customers&q=${encodeURIComponent(l.name)}` })),
  ...clients.map((c) => ({ id: c.id, type: 'Client', label: c.name, sub: `${c.service}, ${c.city}`, to: `/clients?q=${encodeURIComponent(c.name)}` })),
  ...partners.map((p) => ({ id: p.id, type: 'Partner', label: p.company, sub: [p.industry, p.city, stageName(p.stage)].filter(Boolean).join(', '), to: `/partners/${p.id}` })),
  ...websites.map((w) => ({ id: w.id, type: 'Website', label: w.name, sub: w.status, to: '/websites' })),
  ...numbers.map((n) => ({ id: n.id, type: 'Number', label: n.number, sub: [n.site, n.city].filter(Boolean).join(', '), to: `/numbers/${n.number.replace(/\D/g, '').slice(-10)}` })),
  ...calls.map((c) => ({ id: c.id, type: 'Call', label: c.caller, sub: `${c.site}, ${c.city}`, to: `/calls?q=${encodeURIComponent(c.caller)}` })),
]

export function findAll(data, q) {
  const t = q.trim().toLowerCase()
  if (t.length < 2) return []
  return index(data).filter((x) => `${x.type} ${x.label} ${x.sub}`.toLowerCase().includes(t)).slice(0, 8)
}
