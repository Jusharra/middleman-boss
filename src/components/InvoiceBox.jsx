import { useState } from 'react'
import { Modal } from './ui'
import { DUE_DAYS, MAX_LINES, addDays, cash, fees, nice, sum } from '../lib/billing'
import { today, useBilling } from '../lib/useBilling'

// Check the lines, see the email, send it.
export default function InvoiceBox({ p, onClose, onDone }) {
  const { open, send } = useBilling()
  // Kept as it was when the box opened, so a refresh can't change what is being sent.
  const [all] = useState(() => open(p))
  const good = all.filter((l) => !l.why)
  const skipped = all.filter((l) => l.why)
  const [off, setOff] = useState(() => good.slice(MAX_LINES).map((l) => l.key))
  const [step, setStep] = useState('check')
  const [email, setEmail] = useState(p.email)
  const [days, setDays] = useState(Object.hasOwn(DUE_DAYS, p.deal.due) ? p.deal.due : 7)
  const [note, setNote] = useState('Thank you for working with me. You can pay with the button on this invoice.')
  const [ref, setRef] = useState(() => crypto.randomUUID())
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const lines = good.filter((l) => !off.includes(l.key))
  const total = sum(lines)
  const fee = fees(total)
  const due = addDays(today(), Number(days))
  const go = async () => {
    setBusy(true)
    setErr('')
    try {
      const out = await send(p, { email, lines: lines.map(({ key, what, note: small, amount }) => ({ key, what, note: small, amount })), due: Number(days), note, ref }, total, due)
      onDone(out?.warning ? `${out.warning}.` : out?.sample ? 'Sample only, so no email went out.' : `Invoice sent to ${email}.`)
    } catch (e) {
      if (e.answered) setRef(crypto.randomUUID())
      setErr(e.answered ? `Not sent. ${e.message}.` : `${e.message}. It may still have gone out, so check the invoice list before you try again.`)
      setBusy(false)
    }
  }
  return (
    <Modal open wide onClose={() => !busy && onClose()} title={`Invoice for ${p.company}`}>
      {step === 'check' ? (
        <form className="form" onSubmit={(e) => { e.preventDefault(); setErr(''); setStep('see') }}>
          <p className="muted">Untick anything you don't want to charge for.{good.length > MAX_LINES && ` An invoice holds ${MAX_LINES} things, so the rest are for the next one.`}</p>
          <div className="invlines">
            {good.map((l) => <label key={l.key} className={'invline' + (off.includes(l.key) ? ' off' : '')}><input type="checkbox" checked={!off.includes(l.key)} onChange={() => setOff(off.includes(l.key) ? off.filter((x) => x !== l.key) : [...off, l.key])} /><span><b>{l.what}</b><small>{l.note}</small></span><b>{cash(l.amount)}</b></label>)}
          </div>
          {!!skipped.length && <details className="waiting"><summary>{skipped.length} {skipped.length === 1 ? 'call' : 'calls'} left out by your rules</summary>{skipped.map((l) => <div key={l.key} className="rowline"><div>{l.what}<small>{l.note}</small></div><span>{l.why}</span></div>)}</details>}
          <div className="rowline invtotal"><span>Total</span><b>{cash(total)}</b></div>
          <div className="pair">
            <label>Email it to<input required type="email" maxLength="200" value={email} onChange={(e) => setEmail(e.target.value)} /></label>
            <label>They have<select value={days} onChange={(e) => setDays(e.target.value)}>{Object.entries(DUE_DAYS).map(([d, n]) => <option key={d} value={d}>{n}</option>)}</select></label>
          </div>
          <label>Note on the invoice<textarea rows="3" maxLength="1000" value={note} onChange={(e) => setNote(e.target.value)} /></label>
          {total > 0 && <p className="muted">After Stripe's fees you get about {cash(total - fee.bank)} if they pay by bank, or {cash(total - fee.card)} by card.</p>}
          {lines.length > MAX_LINES && <div className="err" role="alert">Untick {lines.length - MAX_LINES} to get down to {MAX_LINES}.</div>}
          <div className="row"><button type="button" className="btn ghost" onClick={onClose}>Go back</button><button className="btn" disabled={total < 0.5 || lines.length > MAX_LINES}>See it first</button></div>
        </form>
      ) : (
        <div className="form">
          <p className="muted">Stripe writes the email and adds your business name. This is what goes on the invoice.</p>
          <div className="paper">
            <small>To {email}</small>
            <h3>{cash(total)}, due {nice(due)}</h3>
            <div className="paperbox">
              {lines.slice(0, 4).map((l) => <div key={l.key} className="rowline"><span>{l.what}</span><span>{cash(l.amount)}</span></div>)}
              {lines.length > 4 && <div className="rowline"><span>and {lines.length - 4} more, listed on the invoice</span><span>{cash(sum(lines.slice(4)))}</span></div>}
              <div className="rowline papersum"><b>Total</b><b>{cash(total)}</b></div>
            </div>
            {note && <p className="notes">{note}</p>}
          </div>
          {err && <div className="err" role="alert">{err}</div>}
          <div className="row"><button className="btn ghost" disabled={busy} onClick={() => setStep('check')}>Change it</button><button className="btn" disabled={busy} onClick={go}>{busy ? 'Sending…' : 'Send invoice'}</button></div>
        </div>
      )}
    </Modal>
  )
}
