import { useData } from './data'
import { openLines } from './billing'

export const today = () => new Intl.DateTimeFormat('en-CA', { timeZone: 'America/Los_Angeles' }).format(new Date())

export async function askBilling(body) {
  const res = await fetch('/api/billing', body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null)
  if (!res) throw new Error('Could not reach the server')
  const out = await res.json().catch(() => ({}))
  if (res.status === 401) window.location.reload()
  // answered: the server said no, so a new try is a fresh one.
  if (!res.ok) throw Object.assign(new Error(out.error || 'Something went wrong'), { answered: Boolean(out.error) })
  return out
}

// What is open for each partner, and the changes an invoice can have. Sample data changes only on this screen.
export function useBilling() {
  const data = useData()
  const { live, load, change, invoices } = data
  const onScreen = (inv, part) => change((d) => ({
    invoices: d.invoices.map((i) => (i.id === inv.id ? { ...i, ...part } : i)),
    jobs: d.jobs.map((j) => (part.status === 'Paid' && inv.items.includes(j.id) ? { ...j, paid: true } : j)),
  }))
  const ask = async (body) => {
    try {
      return await askBilling(body)
    } finally {
      await load()
    }
  }
  return {
    live, load, invoices,
    open: (p) => openLines(data, p, today()),
    send: (p, body, total, due) => (live ? ask({ action: 'send', partnerId: p.id, ...body })
      : change((d) => ({ invoices: [{ id: body.ref, number: 'DEMO', partnerId: p.id, partner: p.company, amount: total, sent: today(), due, status: 'Sent', items: body.lines.map((l) => l.key), link: '', paidOn: '' }, ...d.invoices] })).then(() => ({ sample: true }))),
    set: (i, action) => (live ? ask({ action, id: i.id }) : action === 'remind' ? Promise.resolve() : onScreen(i, action === 'paid' ? { status: 'Paid', paidOn: today() } : { status: 'Cancelled' })),
  }
}
