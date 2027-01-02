import { useCallback, useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import InvoiceBox from '../components/InvoiceBox'
import { InvoiceActions, InvoiceBadge, dueText } from '../components/InvoiceTools'
import { Face, Toast } from '../components/PartnerTools'
import { Count, PageHead } from '../components/ui'
import { useData } from '../lib/data'
import { TYPES, cash, sum } from '../lib/billing'
import { askBilling, useBilling } from '../lib/useBilling'

const KEYS = 'https://dashboard.stripe.com/apikeys'
const count = (n, w) => `${n} ${w}${n === 1 ? '' : 's'}`

function Connect({ onDone }) {
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      await askBilling({ action: 'connect', key })
      await onDone()
    } catch (x) {
      setErr(`${x.message}.`)
      setBusy(false)
    }
  }
  return (
    <form className="card form narrow reveal" onSubmit={save}>
      <h3>Connect Stripe</h3>
      <p className="muted">Stripe emails your invoices and takes the payment. You need a key that can only do invoices, not your whole account.</p>
      <ol className="steps">
        <li><a className="link" href={KEYS} target="_blank" rel="noreferrer">Open your Stripe keys</a> and make a new key with custom permissions</li>
        <li>Name it HQ, then set Customers to Write and Invoices to Write. Leave the rest at None</li>
        <li>Copy the key and paste it here. HQ locks it away and never shows it again</li>
      </ol>
      <label>Stripe key<input required type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} /></label>
      {err && <div className="err" role="alert">{err}</div>}
      <button className="btn" disabled={busy}>{busy ? 'Connecting…' : 'Connect'}</button>
    </form>
  )
}

export default function Billing() {
  const { partners, phone } = useData()
  const { live, load, open, invoices } = useBilling()
  const [stripe, setStripe] = useState(null)
  const [box, setBox] = useState(null)
  const [msg, setMsg] = useState('')
  const reload = useRef(load)
  reload.current = load

  // Opening the page also asks Stripe which invoices were paid.
  const check = useCallback(async () => {
    if (!live) return
    const out = await askBilling().catch((e) => ({ problem: e.message }))
    setStripe(out)
    if (out.changed) await reload.current()
  }, [live])
  useEffect(() => { check() }, [check])
  const disconnect = async () => {
    try {
      await askBilling({ action: 'disconnect' })
      setMsg('Stripe is disconnected.')
      await check()
    } catch (e) {
      setMsg(`${e.message}.`)
    }
  }

  const off = stripe?.connected === false
  const ready = partners.filter((p) => p.deal && !p.archived).map((p) => ({ p, lines: open(p).filter((l) => !l.why) })).filter((r) => r.lines.length)
  const of = (s) => invoices.filter((i) => i.status === s)
  const tiles = [['Ready to bill', sum(ready.flatMap((r) => r.lines)), count(ready.length, 'partner')], ['Waiting to be paid', sum(of('Sent')), count(of('Sent').length, 'invoice')], ['Overdue', sum(of('Overdue')), count(of('Overdue').length, 'invoice')], ['Paid so far', sum(of('Paid')), count(of('Paid').length, 'invoice')]]
  return (
    <>
      <PageHead title="Billing" sub="What partners owe you, and what they've paid">{stripe?.connected && <button className="btn ghost" onClick={disconnect}>Disconnect Stripe</button>}</PageHead>
      {stripe?.problem && <div className="err" role="alert">{stripe.problem}. Paid invoices may not be up to date.</div>}
      {live && phone.error && <div className="err" role="alert">CallFire can't be reached, so some calls may be missing here.</div>}
      {off && <Connect onDone={async () => { await check(); setMsg('Stripe is connected.') }} />}
      <div className={'grid4' + (off ? ' moneygap' : '')}>{tiles.map(([n, v, s]) => <div key={n} className="card kpi reveal"><small>{n}</small><b><Count value={v} prefix="$" /></b><span>{s}</span></div>)}</div>
      <h2 className="gap">Ready to bill</h2>
      {!ready.length && <div className="card muted">{partners.some((p) => p.deal) ? 'Everyone is billed. New calls, finished jobs and monthly fees show up here.' : <>No deals yet. Open a <Link className="link" to="/partners">partner</Link>, pick Deal and billing, and choose how they pay you.</>}</div>}
      <div className="grid3">{ready.map(({ p, lines }) => (
        <div key={p.id} className="card reveal billcard">
          <div className="dealtop"><Face p={p} /><div><Link to={`/partners/${p.id}?tab=billing`}><b>{p.company}</b></Link><small className="muted">{TYPES[p.deal.type]}</small></div></div>
          <div className="billsum">{cash(sum(lines))}</div>
          <p className="muted">{lines.length === 1 ? lines[0].what : p.deal.type === 'call' ? `${lines.length} calls at ${cash(p.deal.fee)}` : p.deal.type === 'commission' ? `${lines.length} finished jobs` : p.deal.type === 'flat' ? `${lines.length} monthly fees` : `${lines.length} things to charge for`}</p>
          <button className="btn" disabled={off} onClick={() => setBox(p)}>Check and send</button>
        </div>
      ))}</div>
      <h2 className="gap">Invoices</h2>
      {!invoices.length ? <div className="card muted">None yet.</div> : <div className="card tablecard reveal"><table><thead><tr><th>Partner</th><th>Amount</th><th>Status</th><th>When</th><th>Number</th><th></th></tr></thead>
        <tbody>{invoices.map((i) => <tr key={i.id}><td><Link to={`/partners/${i.partnerId}?tab=billing`}>{i.partner}</Link></td><td>{cash(i.amount)}</td><td><InvoiceBadge i={i} /></td><td>{dueText(i)}</td><td>{i.number}</td><td><InvoiceActions i={i} onMsg={setMsg} /></td></tr>)}</tbody></table></div>}
      {box && <InvoiceBox p={box} onClose={() => setBox(null)} onDone={(m) => { setBox(null); setMsg(m) }} />}
      <Toast msg={msg} onClose={() => setMsg('')} />
    </>
  )
}
