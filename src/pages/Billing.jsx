import { useState } from 'react'
import { Link } from 'react-router-dom'
import InvoiceBox from '../components/InvoiceBox'
import { Face, Toast } from '../components/PartnerTools'
import { Badge, Count, PageHead } from '../components/ui'
import { useData } from '../lib/data'
import { useBilling } from '../lib/billingStore'
import { TYPES, cash, sum } from '../lib/billing'

export default function Billing() {
  const { partners } = useData()
  const { deals, open, invoices, paid } = useBilling()
  const [box, setBox] = useState(null)
  const [msg, setMsg] = useState('')
  const ready = partners.filter((p) => deals[p.id]?.type).map((p) => ({ p, lines: open(p.id).filter((l) => l.amount) })).filter((r) => r.lines.length)
  const of = (s) => invoices.filter((i) => i.status === s)
  const count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`
  const add = (rows) => sum(rows)
  const tiles = [['Ready to bill', add(ready.flatMap((r) => r.lines)), count(ready.length, 'partner')], ['Waiting to be paid', add(of('Sent')), count(of('Sent').length, 'invoice')], ['Overdue', add(of('Overdue')), count(of('Overdue').length, 'invoice')], ['Paid so far', add(of('Paid')), count(of('Paid').length, 'invoice')]]
  return (
    <>
      <PageHead title="Billing" sub="What partners owe you, and what they've paid" />
      <div className="grid4">{tiles.map(([n, v, s]) => <div key={n} className="card kpi reveal"><small>{n}</small><b><Count value={v} prefix="$" /></b><span>{s}</span></div>)}</div>
      <h2 className="gap">Ready to bill</h2>
      {!ready.length && <div className="card muted">Everyone is billed. New calls and finished jobs show up here by themselves.</div>}
      <div className="grid3">{ready.map(({ p, lines }) => (
        <div key={p.id} className="card reveal billcard">
          <div className="dealtop"><Face p={p} /><div><Link to={`/partners/${p.id}`}><b>{p.company}</b></Link><small className="muted">{TYPES[deals[p.id].type]}</small></div></div>
          <div className="billsum">{cash(sum(lines))}</div>
          <p className="muted">{deals[p.id].type === 'call' ? `${lines.length} calls in December at ${cash(deals[p.id].fee)}` : deals[p.id].type === 'commission' ? `${deals[p.id].pct}% of ${lines.length} finished jobs` : lines[0].what}</p>
          <button className="btn" onClick={() => setBox(p)}>Check and send</button>
        </div>
      ))}</div>
      <h2 className="gap">Invoices</h2>
      <div className="card tablecard reveal"><table><thead><tr><th>Partner</th><th>Amount</th><th>Status</th><th>For</th><th>Due</th><th>Number</th><th></th></tr></thead>
        <tbody>{invoices.map((i) => <tr key={i.id}><td><Link to={`/partners/${i.partnerId}`}>{partners.find((p) => p.id === i.partnerId)?.company}</Link></td><td>{cash(i.amount)}</td><td><Badge tone={{ Paid: 'green', Overdue: 'red', Sent: 'gold' }[i.status]}>{i.status}</Badge></td><td>{i.what}</td><td>{i.due}</td><td>{i.id}</td>
          <td>{i.status !== 'Paid' && <span className="row">{i.status === 'Overdue' && <button className="textlink" onClick={() => setMsg('Reminder ready for you to send. Sample only.')}>Send a reminder</button>}<button className="textlink" onClick={() => { paid(i.id); setMsg(`${i.id} marked paid.`) }}>Mark paid</button></span>}</td></tr>)}</tbody></table></div>
      {box && <InvoiceBox p={box} onClose={() => setBox(null)} onDone={(m) => { setBox(null); setMsg(m) }} />}
      <Toast msg={msg} onClose={() => setMsg('')} />
    </>
  )
}
