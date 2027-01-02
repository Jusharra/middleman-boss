import { useState } from 'react'
import { Modal } from './ui'
import { cash, fees, sum } from '../lib/billing'
import { useBilling } from '../lib/billingStore'

const plus = (days) => new Date(Date.UTC(2027, 0, 2 + Number(days || 0))).toISOString().slice(0, 10)
const nice = (d) => new Date(`${d}T12:00`).toLocaleDateString('en-US', { month: 'long', day: 'numeric' })

// Check the lines, see the email, send it.
export default function InvoiceBox({ p, onClose, onDone }) {
  const { deals, open, send } = useBilling()
  const all = open(p.id)
  const good = all.filter((l) => l.amount)
  const skipped = all.filter((l) => !l.amount)
  const [off, setOff] = useState([])
  const [step, setStep] = useState('check')
  const [due, setDue] = useState(plus(deals[p.id]?.due))
  const [note, setNote] = useState(`Hi,\n\nHere is your invoice. You can pay by card or bank from the button below.\n\nThank you for working with me.`)
  const lines = good.filter((l) => !off.includes(l.id))
  const total = sum(lines)
  const fee = fees(total)
  return (
    <Modal open wide onClose={onClose} title={`Invoice for ${p.company}`}>
      {step === 'check' ? (
        <div className="form">
          <p className="muted">Untick anything you don't want to charge for.</p>
          <div className="invlines">
            {good.map((l) => <label key={l.id} className={'invline' + (off.includes(l.id) ? ' off' : '')}><input type="checkbox" checked={!off.includes(l.id)} onChange={() => setOff(off.includes(l.id) ? off.filter((x) => x !== l.id) : [...off, l.id])} /><span><b>{l.what}</b><small>{l.note}</small></span><b>{cash(l.amount)}</b></label>)}
          </div>
          {!!skipped.length && <details className="waiting"><summary>{skipped.length} calls left out by your rules</summary>{skipped.map((l) => <div key={l.id} className="rowline"><div>{l.what}<small>{l.note}</small></div><span>{l.why}</span></div>)}</details>}
          <div className="rowline invtotal"><span>Total</span><b>{cash(total)}</b></div>
          <div className="pair">
            <label>Email it to<input type="email" defaultValue={p.email} /></label>
            <label>Due<input type="date" value={due} onChange={(e) => setDue(e.target.value)} /></label>
          </div>
          <label>Note on the email<textarea rows="5" value={note} onChange={(e) => setNote(e.target.value)} /></label>
          <p className="muted">After fees you get {cash(total - fee.bank)} if they pay by bank, or {cash(total - fee.card)} by card.</p>
          <div className="row"><button className="btn ghost" onClick={onClose}>Go back</button><button className="btn" disabled={!lines.length} onClick={() => setStep('see')}>See the email</button></div>
        </div>
      ) : (
        <div className="form">
          <div className="paper">
            <small>To {p.email || 'their email'}</small>
            <h3>Invoice from Empress Services Group, {cash(total)}</h3>
            <p className="notes">{note}</p>
            <div className="paperbox">
              {lines.slice(0, 4).map((l) => <div key={l.id} className="rowline"><span>{l.what}</span><span>{cash(l.amount)}</span></div>)}
              {lines.length > 4 && <div className="rowline"><span>and {lines.length - 4} more, listed on the invoice</span><span>{cash(sum(lines.slice(4)))}</span></div>}
              <div className="rowline papersum"><b>Due {nice(due)}</b><b>{cash(total)}</b></div>
            </div>
            <span className="paybtn">Pay this invoice</span>
            <small>Invoice PDF attached</small>
          </div>
          <div className="row"><button className="btn ghost" onClick={() => setStep('check')}>Change it</button><button className="btn" onClick={() => { send(p, lines, due); onDone(`Invoice sent to ${p.company}. Sample only, so no email went out.`) }}>Send invoice</button></div>
        </div>
      )}
    </Modal>
  )
}
