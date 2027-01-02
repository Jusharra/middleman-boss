import { useState } from 'react'
import { Badge, Modal } from './ui'
import { cash, nice } from '../lib/billing'
import { useBilling } from '../lib/useBilling'

export const InvoiceBadge = ({ i }) => <Badge tone={{ Paid: 'green', Overdue: 'red', Sent: 'gold' }[i.status]}>{i.status}</Badge>

const ASK = {
  remind: { title: 'Email it again?', go: 'Send it again', text: (i) => `Stripe emails the same invoice for ${cash(i.amount)} to ${i.partner} once more.`, done: 'Reminder sent.' },
  paid: { title: 'Mark it paid?', go: 'Mark paid', text: (i) => `Use this when ${i.partner} paid you ${cash(i.amount)} another way, like cash or Zelle. This can't be undone.`, done: 'Marked paid.' },
  cancel: { title: 'Cancel this invoice?', go: 'Cancel invoice', text: () => "They won't be able to pay it any more. What was on it goes back to Ready to bill. This can't be undone.", done: 'Invoice cancelled.' },
}

// The buttons on an invoice that isn't settled. Each one asks first.
export function InvoiceActions({ i, onMsg }) {
  const { set } = useBilling()
  const [what, setWhat] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const box = ASK[what]
  const pick = (w) => { setErr(''); setWhat(w) }
  const go = async () => {
    setBusy(true)
    setErr('')
    try {
      await set(i, what)
      onMsg(box.done)
      setWhat('')
    } catch (e) {
      setErr(`${e.message}.`)
    }
    setBusy(false)
  }
  return (
    <span className="row">
      {i.link && <a className="textlink" href={i.link} target="_blank" rel="noreferrer">See it</a>}
      {!['Paid', 'Cancelled'].includes(i.status) && <>
        {i.status !== 'Not sent' && <><button className="textlink" onClick={() => pick('remind')}>Send a reminder</button><button className="textlink" onClick={() => pick('paid')}>Mark paid</button></>}
        <button className="textlink" onClick={() => pick('cancel')}>Cancel</button>
      </>}
      {box && <Modal open onClose={() => !busy && setWhat('')} title={box.title}>
        <p>{box.text(i)}</p>
        {err && <div className="err" role="alert">{err}</div>}
        <div className="row"><button className="btn ghost" disabled={busy} onClick={() => setWhat('')}>Go back</button><button className="btn" disabled={busy} onClick={go}>{busy ? 'Working…' : box.go}</button></div>
      </Modal>}
    </span>
  )
}

export const dueText = (i) => (i.status === 'Paid' ? `Paid ${i.paidOn ? nice(i.paidOn) : ''}` : i.due ? `Due ${nice(i.due)}` : '')
