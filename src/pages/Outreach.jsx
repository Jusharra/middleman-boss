import { useState } from 'react'
import { Mail, Phone } from 'lucide-react'
import { useData } from '../lib/data'
import { gmailLink, mailLink, pitch, toPitch, waiting } from '../lib/outreach'
import { digits } from '../lib/phone'
import { local } from '../lib/store'
import Inbox from '../components/Inbox'
import { Badge, PageHead } from '../components/ui'

const when = (d) => new Date(d).toLocaleDateString([], { month: 'short', day: 'numeric' })

function Pitch({ item, from }) {
  const { change, live } = useData()
  const { t, p } = item
  const [mail, setMail] = useState(null)
  const [contact, setContact] = useState({ partnerEmail: p.email || '', partnerPhone: p.phone || '' })
  const [fix, setFix] = useState(false)
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const draft = mail || pitch(item, from)

  const run = async (patch, body) => {
    setBusy(true)
    setErr('')
    try {
      await change(patch, body)
      return true
    } catch (e) {
      setErr(`Not saved. ${e.message}.`)
    } finally {
      setBusy(false)
    }
  }
  const partner = (part) => (d) => ({ partners: d.partners.map((x) => (x.id === p.id ? { ...x, ...part } : x)) })
  const done = (type) => run(partner({ stage: 'Pitched' }), { action: 'logOutreach', partnerId: p.id, territoryId: t.id, type, subject: draft.subject })
  const save = async (e) => {
    e.preventDefault()
    if (await run(partner({ email: contact.partnerEmail, phone: contact.partnerPhone }), { action: 'savePartnerContact', id: p.id, ...contact })) setFix(false)
  }

  return (
    <div className="card form pitch">
      <div className="rowline"><div><h3>{p.company}</h3><small>{t.name}. Got {t.sent} of {t.given} free leads.</small></div><Badge tone="red">Free leads used up</Badge></div>
      {p.email && !fix && <>
        <p className="muted">To: {p.contact ? `${p.contact}, ` : ''}{p.email} <button type="button" className="textlink" onClick={() => setFix(true)}>Change</button></p>
        <label>Subject<input value={draft.subject} onChange={(e) => setMail({ ...draft, subject: e.target.value })} /></label>
        <label>Email<textarea rows="13" value={draft.body} onChange={(e) => setMail({ ...draft, body: e.target.value })} /></label>
        <div className="row">
          <a className="btn" href={gmailLink(p.email, draft)} target="_blank" rel="noreferrer"><Mail size={15} /> Open in Gmail</a>
          <a className="btn ghost" href={mailLink(p.email, draft)}>Other email app</a>
        </div>
      </>}
      {(!p.email || fix) && (
        <form className="form" onSubmit={save}>
          {!p.email && <p className="tipline">There's no email for this partner. {p.phone ? 'Give them a call, or add an email to write to them.' : 'Add an email or phone number so you can reach them.'}</p>}
          <div className="pair">
            <label>Email<input type="email" value={contact.partnerEmail} onChange={(e) => setContact({ ...contact, partnerEmail: e.target.value })} /></label>
            <label>Phone<input type="tel" value={contact.partnerPhone} onChange={(e) => setContact({ ...contact, partnerPhone: e.target.value })} /></label>
          </div>
          <div className="row"><button className="btn ghost" disabled={busy}>Save contact</button></div>
        </form>
      )}
      <div className="row after">
        {p.phone && <a className="btn ghost" href={`tel:+1${digits(p.phone)}`}><Phone size={15} /> Call {p.phone}</a>}
        <span className="grow" />
        {p.email && <button type="button" className="btn ghost" disabled={busy} onClick={() => done('Email')}>I sent it</button>}
        <button type="button" className="btn ghost" disabled={busy} onClick={() => done('Call')}>I called them</button>
      </div>
      {err && <div className="err">{err}</div>}
      {!live && <p className="muted">Sample partner, so nothing is saved.</p>}
    </div>
  )
}

export default function Outreach() {
  const data = useData()
  const [from, setFrom] = useState(local.get('sign-as') || '')
  const ready = toPitch(data)
  const sent = waiting(data)

  return (
    <>
      <PageHead title="Outreach" sub="Emails and calls to the businesses you work with" />

      <Inbox />

      <div className="rowline gap"><h2>Free leads used up</h2>{!!ready.length && <label className="signas">Sign emails as <input value={from} placeholder="Your name" maxLength="60" onChange={(e) => { setFrom(e.target.value); local.set('sign-as', e.target.value) }} /></label>}</div>
      {!ready.length && <div className="card muted">Nobody to pitch right now. When a partner uses up their free leads, their email shows up here for you to check and send.</div>}
      <div className="pitches">{ready.map((x) => <Pitch key={x.t.id} item={x} from={from} />)}</div>

      {!!sent.length && <>
        <h2 className="gap">Waiting for an answer</h2>
        <div className="card">{sent.map(({ t, p }) => {
          const last = data.outreach.find((o) => o.partnerId === p.id)
          return <div key={t.id} className="rowline"><div><b>{p.company}</b><small>{t.name}{last ? `. ${last.type === 'Email' ? 'Emailed' : 'Called'} ${when(last.date)}` : ''}</small></div><Badge tone="gold">{p.stage}</Badge></div>
        })}</div>
      </>}
    </>
  )
}
