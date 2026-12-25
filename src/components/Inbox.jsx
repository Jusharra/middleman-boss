import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, Copy, Mail, RotateCcw } from 'lucide-react'
import { useData } from '../lib/data'
import { EMAIL_STATUSES, TAB_NAMES, byStatus, emailTone, lastCheck, noAddress } from '../lib/inbox'
import { Badge, Tabs } from './ui'

const when = (d) => new Date(d).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })

export function EmailCard({ e, showPartner = true }) {
  const { partners, change, live } = useData()
  const [err, setErr] = useState('')
  const [copied, setCopied] = useState(false)
  const run = async (part, body) => {
    setErr('')
    try {
      await change((d) => ({ emails: d.emails.map((x) => (x.id === e.id ? { ...x, ...part } : x)) }), { id: e.id, ...body })
    } catch (x) {
      setErr(`Not saved. ${x.message}.`)
    }
  }
  const done = e.status === 'Done'
  const mark = () => run({ status: done ? 'Needs Reply' : 'Done' }, { action: 'markEmail', done: !done })
  const link = (ev) => {
    const p = partners.find((x) => x.id === ev.target.value)
    if (p) run({ partnerId: p.id, partner: p.company }, { action: 'linkEmail', partnerId: p.id })
  }
  const copy = async () => {
    try {
      await navigator.clipboard.writeText(e.reply)
      setCopied(true)
    } catch {
      setErr('Your browser blocked copying. Select the text and copy it yourself.')
    }
  }

  return (
    <div className="card form pitch email">
      <div className="rowline">
        <div>
          <h3>{showPartner ? (e.partnerId ? <Link to={`/partners/${e.partnerId}`}>{e.partner}</Link> : e.name || e.email) : e.subject}</h3>
          <small>{[showPartner && e.subject, e.email, e.date && when(e.date)].filter(Boolean).join(' · ')}</small>
        </div>
        <Badge tone={emailTone[e.status]}>{TAB_NAMES[e.status]}</Badge>
      </div>
      {e.summary && <p className="notes">{e.summary}</p>}
      {e.next && <p className="tipline">Next: {e.next}</p>}
      {e.reply && !done && <div className="msg"><small className="muted">{e.drafted ? 'Suggested reply, saved as a draft in Gmail' : 'Suggested reply'}</small><p className="notes">{e.reply}</p></div>}
      {!e.partnerId && <label>Who is this?<select value="" onChange={link}><option value="">Link to a lead or partner</option>{partners.filter((p) => !p.archived).map((p) => <option key={p.id} value={p.id}>{p.company}</option>)}</select></label>}
      <div className="row after">
        {e.url && <a className="btn" href={e.url} target="_blank" rel="noreferrer"><Mail size={15} /> {e.drafted && !done ? 'Open draft in Gmail' : 'Open in Gmail'}</a>}
        {e.reply && !done && <button type="button" className="btn ghost" onClick={copy}><Copy size={15} /> {copied ? 'Copied' : 'Copy reply'}</button>}
        <span className="grow" />
        <button type="button" className="btn ghost" onClick={mark}>{done ? <><RotateCcw size={15} /> Bring back</> : <><Check size={15} /> Done</>}</button>
      </div>
      {err && <div className="err">{err}</div>}
      {!live && <p className="muted">Sample email, so nothing is saved.</p>}
    </div>
  )
}

function Inboxes() {
  const { inboxes, change } = useData()
  const [err, setErr] = useState('')
  const flip = async (i) => {
    setErr('')
    try {
      await change((d) => ({ inboxes: d.inboxes.map((x) => (x.id === i.id ? { ...x, on: !i.on } : x)) }), { action: 'setInbox', id: i.id, on: !i.on })
    } catch (x) {
      setErr(`Not saved. ${x.message}.`)
    }
  }
  return (
    <div className="card form inboxes">
      <h3>Your inboxes</h3>
      {inboxes.map((i) => (
        <label key={i.id} className="switch">
          <span><b className="wrap">{i.mailbox}</b><small>{!i.on ? 'Not checked' : i.checked ? `Checked ${when(i.checked)}` : 'Will be read at the next check'}</small></span>
          <input type="checkbox" checked={i.on} onChange={() => flip(i)} />
        </label>
      ))}
      {err && <div className="err">{err}</div>}
    </div>
  )
}

export default function Inbox() {
  const { emails, inboxes, partners } = useData()
  const [tab, setTab] = useState('')
  const groups = byStatus(emails)
  const shown = tab || EMAIL_STATUSES.find((s) => groups[s].length) || 'Needs Reply'
  const missing = noAddress(partners)
  const notes = inboxes.filter((i) => i.on && i.summary)
  const checked = lastCheck(inboxes)

  return (
    <section className="inbox">
      <h2>Partner email</h2>
      <div className="inboxtop">
        <div className="card">
          <h3>Summary</h3>
          {notes.length ? notes.map((i) => <p key={i.id} className="notes">{notes.length > 1 && <b>{i.mailbox}: </b>}{i.summary}</p>) : <p className="muted">{checked ? 'Nothing to report.' : 'The first check hasn\'t run yet.'}</p>}
          {!!missing.length && <p className="tipline">{missing.length === 1 ? `${missing[0].company} has` : `${missing.length} businesses have`} no email address saved. <Link className="textlink" to="/leads">Add one on their page</Link> so their messages are matched here.</p>}
        </div>
        <Inboxes />
      </div>
      {!!emails.length && <>
        <Tabs value={shown} onChange={setTab} options={EMAIL_STATUSES.map((s) => [s, `${TAB_NAMES[s]} (${groups[s].length})`])} />
        <div className="pitches">{groups[shown].map((e) => <EmailCard key={e.id} e={e} />)}</div>
        {!groups[shown].length && <div className="card muted">Nothing here right now.</div>}
      </>}
    </section>
  )
}
