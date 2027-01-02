import { createContext, useContext, useState } from 'react'
import { callLog, crmOf, deals as startDeals, pastInvoices } from '../data/billing'
import { linesFor } from './billing'
import { useData } from './data'

// PREVIEW ONLY. Keeps the sample deals, invoices and connections while the page is open.
const Ctx = createContext(null)
export const useBilling = () => useContext(Ctx)

export function BillingProvider({ children }) {
  const { jobs } = useData()
  const [deals, setDeals] = useState(startDeals)
  const [invoices, setInvoices] = useState(pastInvoices)
  const [billed, setBilled] = useState([])
  const [crm, setCrm] = useState(crmOf)
  const open = (id) => linesFor(deals[id], { calls: callLog[id], jobs: jobs.filter((j) => j.partnerId === id) }).filter((l) => !billed.includes(id + l.id))
  const send = (p, lines, due) => {
    setBilled((b) => [...b, ...lines.map((l) => p.id + l.id)])
    setInvoices((v) => [{ id: `INV-${1001 + v.length}`, partnerId: p.id, what: lines.length === 1 ? lines[0].what : `${lines.length} items`, amount: lines.reduce((s, l) => s + l.amount, 0), sent: '2027-01-02', due, status: 'Sent' }, ...v])
  }
  const paid = (id) => setInvoices((v) => v.map((i) => (i.id === id ? { ...i, status: 'Paid' } : i)))
  return <Ctx.Provider value={{ deals, setDeal: (id, d) => setDeals((x) => ({ ...x, [id]: d })), invoices, open, send, paid, crm, setCrm: (id, c) => setCrm((x) => ({ ...x, [id]: c })) }}>{children}</Ctx.Provider>
}
