import { useState } from 'react'
import { Link } from 'react-router-dom'
import { Check, ExternalLink, Pencil, Phone, Plus, RotateCcw, Save, Send, Trash2 } from 'lucide-react'
import { useData } from '../lib/data'
import { COLORS, EMAIL_STATUSES, KINDS, PROVIDERS, TAB_NAMES, byStatus, emailTone, noAddress } from '../lib/inbox'
import { Badge, Modal, Tabs } from './ui'

const when = (d) => new Date(d).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const Tag = ({ i }) => <span className="mailtag"><i style={{ background: i.color }} />{i.service}</span>

export function EmailCard({ e, showPartner = true }) {
  const { partners, inboxes, change } = useData()
  const inbox = inboxes.find((i) => i.id === e.inboxId)
  const [text, setText] = useState(e.reply)
  const [asking, setAsking] = useState(false)
  const [note, setNote] = useState('')
  const set = (part) => change((d) => ({ emails: d.emails.map((x) => (x.id === e.id ? { ...x, ...part } : x)) }))
  const done = e.status === 'Done'
  const site = e.kind === 'site'
  const link = (ev) => {
    const p = partners.find((x) => x.id === ev.target.value)
    if (p) set({ partnerId: p.id, partner: p.company })
  }

  return (
    <div className="card form pitch email" style={{ borderLeft: `3px solid ${inbox.color}` }}>
      <div className="rowline">
        <div>
          <h3>{showPartner ? (e.partnerId ? <Link to={`/partners/${e.partnerId}`}>{e.partner}</Link> : e.name) : e.subject}</h3>
          <small>{[showPartner && (site ? `Request from ${e.site}` : e.subject), e.email || e.phone, when(e.date)].filter(Boolean).join(' · ')}</small>
        </div>
        <div className="tags"><Tag i={site ? { ...inbox, service: e.service } : inbox} /><Badge tone={site ? 'gold' : undefined}>{KINDS[e.kind].name}</Badge></div>
      </div>
      <p className="notes">{e.summary}</p>
      {e.next && !done && <p className="tipline">Next: {e.next}</p>}
      {e.kind === 'partner' && !e.partnerId && !done && <label>Who is this?<select value="" onChange={link}><option value="">Link to a lead or partner</option>{partners.map((p) => <option key={p.id} value={p.id}>{p.company}</option>)}</select></label>}
      {e.reply && !done && <label>Suggested reply, from {inbox.mailbox}<textarea rows="11" value={text} onChange={(x) => { setText(x.target.value); setNote('') }} /></label>}
      <div className="row after">
        {site && !done && <a className="btn" href={`tel:${e.phone}`}><Phone size={15} /> Call {e.phone}</a>}
        {e.reply && !done && !asking && <>
          <button type="button" className="btn" onClick={() => setAsking(true)}><Send size={15} /> Send</button>
          <button type="button" className="btn ghost" onClick={() => setNote(`In the real version this is saved in the Drafts folder of ${inbox.mailbox}.`)}><Save size={15} /> Save as draft</button>
        </>}
        {asking && <>
          <span>Send this to {e.email} from <b>{inbox.mailbox}</b>?</span>
          <button type="button" className="btn" onClick={() => { setAsking(false); set({ status: 'Waiting', reply: '', next: '', summary: 'You just replied. Waiting to hear back.', date: new Date().toISOString() }) }}>Yes, send it</button>
          <button type="button" className="btn ghost" onClick={() => setAsking(false)}>Go back</button>
        </>}
        <span className="grow" />
        {!asking && <button type="button" className="btn ghost" onClick={() => set({ status: done ? 'Needs Reply' : 'Done' })}>{done ? <><RotateCcw size={15} /> Bring back</> : <><Check size={15} /> Done</>}</button>}
      </div>
      {note && <p className="muted">{note}</p>}
    </div>
  )
}

const BLANK = { provider: 'Gmail', mailbox: '', service: '', show: Object.keys(KINDS), also: '', sign: '', offer: '' }

function InboxForm({ inbox, onClose }) {
  const { niches, inboxes, change } = useData()
  const [form, setForm] = useState(inbox || BLANK)
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const toggle = (k) => setForm({ ...form, show: form.show.includes(k) ? form.show.filter((x) => x !== k) : [...form.show, k] })
  const how = PROVIDERS[form.provider]
  const save = (e) => {
    e.preventDefault()
    change((d) => ({
      inboxes: inbox ? d.inboxes.map((i) => (i.id === inbox.id ? { ...i, ...form } : i))
        : [...d.inboxes, { ...form, id: `i${Date.now()}`, on: true, checked: '', summary: 'Connected. The first check is on its way.', color: COLORS[inboxes.length % COLORS.length] }],
    }))
    onClose()
  }
  return (
    <form className="form" onSubmit={save}>
      {!inbox && <>
        <div className="chips">{Object.keys(PROVIDERS).map((p) => <button type="button" key={p} aria-pressed={form.provider === p} className={'chip' + (form.provider === p ? ' on' : '')} onClick={() => setForm({ ...form, provider: p })}>{p === 'Hostinger' ? 'My domain (Hostinger)' : p}</button>)}</div>
        <label>Email address<input required type="email" placeholder={how.hint} value={form.mailbox} onChange={set('mailbox')} /></label>
        <div className="msg"><b>Get the password</b><ol className="steps">{how.steps.map((s) => <li key={s}>{s}</li>)}</ol><a className="link" href={how.where} target="_blank" rel="noreferrer">Open that page <ExternalLink size={13} /></a></div>
        <label>{how.secret}<input disabled placeholder="Turned off in this preview" /></label>
      </>}
      <label>What is this inbox for?<input required list="mail-services" placeholder="Roadside Assistance" value={form.service} onChange={set('service')} /></label>
      <datalist id="mail-services">{niches.map((n) => <option key={n.id} value={n.name} />)}</datalist>
      <fieldset className="only"><legend>Only show me</legend>
        {Object.entries(KINDS).map(([k, { name, what }]) => <label key={k}><input type="checkbox" checked={form.show.includes(k)} onChange={() => toggle(k)} /><span><b>{name}</b><small>{what}</small></span></label>)}
        <small>Everything else stays in your mailbox. HQ doesn't show it or save it.</small>
      </fieldset>
      <label>Always show emails that mention<input placeholder="Your LLC name, a website, a person" value={form.also} onChange={set('also')} /></label>
      <label>Sign emails as<input placeholder="Your name, business name" value={form.sign} onChange={set('sign')} /></label>
      <label>How should outreach sound for this service?<textarea rows="4" placeholder="What you offer them, what matters in this industry, anything to never say" value={form.offer} onChange={set('offer')} /></label>
      <div className="row">
        <button type="button" className="btn ghost" onClick={onClose}>Go back</button><button className="btn" disabled={!form.show.length && !form.also.trim()}>{inbox ? 'Save' : 'Connect inbox'}</button>
        {inbox && <><span className="grow" /><button type="button" className="btn ghost" onClick={() => { change((d) => ({ inboxes: d.inboxes.filter((i) => i.id !== inbox.id), emails: d.emails.filter((e) => e.inboxId !== inbox.id) })); onClose() }}><Trash2 size={15} /> Remove</button></>}
      </div>
    </form>
  )
}

export default function Inbox() {
  const { emails, inboxes, partners } = useData()
  const [tab, setTab] = useState('')
  const [only, setOnly] = useState('')
  const [kind, setKind] = useState('')
  const [form, setForm] = useState(null)
  const chosen = inboxes.find((i) => i.id === only)
  const visible = emails.filter((e) => inboxes.find((i) => i.id === e.inboxId)?.show.includes(e.kind))
  const here = visible.filter((e) => !chosen || e.inboxId === chosen.id)
  const groups = byStatus(here.filter((e) => !kind || e.kind === kind))
  const shown = tab || EMAIL_STATUSES.find((s) => groups[s].length) || 'Needs Reply'
  const missing = noAddress(partners)
  const waiting = (id) => visible.filter((e) => e.status === 'Needs Reply' && (!id || e.inboxId === id)).length
  const Pick = ({ id, color, title, sub }) => (
    <button type="button" className={'mailbox' + (only === id ? ' on' : '')} aria-pressed={only === id} onClick={() => { setOnly(id); setKind(''); setTab('') }}>
      <i style={{ background: color }} /><span><b>{title}</b><small>{sub}</small></span>{!!waiting(id) && <em>{waiting(id)}</em>}
    </button>
  )

  return (
    <section className="inbox">
      <div className="rowline"><h2>Business email</h2><button type="button" className="btn add" onClick={() => setForm({})}><Plus size={16} /> Add an inbox</button></div>
      <div className="mail">
        <nav className="mailboxes" aria-label="Your inboxes">
          <Pick id="" color="#fff" title="All inboxes" sub={`${inboxes.length} connected`} />
          {inboxes.map((i) => <Pick key={i.id} id={i.id} color={i.color} title={i.service} sub={i.mailbox} />)}
        </nav>
        <div className="mailmain">
          <div className="card">
            <div className="rowline"><h3>{chosen ? chosen.service : 'Summary'}</h3>{chosen && <button type="button" className="textlink" onClick={() => setForm(chosen)}><Pencil size={13} /> Edit this inbox</button>}</div>
            {(chosen ? [chosen] : inboxes).map((i) => <p key={i.id} className="notes">{!chosen && <Tag i={i} />}{i.summary}</p>)}
            {!chosen && <small className="muted">Only business email shows here. Personal mail, receipts and newsletters stay in your mailbox.</small>}
            {chosen?.checked && <small className="muted">Checked {when(chosen.checked)}</small>}
            {!chosen && !!missing.length && <p className="tipline">{missing.length} businesses have no email address saved, so their messages can't be matched yet.</p>}
          </div>
          <div className="chips">{[['', 'All business email'], ...Object.entries(KINDS).filter(([k]) => !chosen || chosen.show.includes(k)).map(([k, v]) => [k, v.name])].map(([k, name]) => <button type="button" key={k} aria-pressed={kind === k} className={'chip' + (kind === k ? ' on' : '')} onClick={() => { setKind(k); setTab('') }}>{name} ({here.filter((e) => (!k || e.kind === k) && e.status !== 'Done').length})</button>)}</div>
          <Tabs value={shown} onChange={setTab} options={EMAIL_STATUSES.map((s) => [s, `${TAB_NAMES[s]} (${groups[s].length})`])} />
          <div className="pitches">{groups[shown].map((e) => <EmailCard key={e.id + e.status} e={e} />)}</div>
          {!groups[shown].length && <div className="card muted">Nothing here right now.</div>}
        </div>
      </div>
      <Modal open={Boolean(form)} onClose={() => setForm(null)} title={form?.id ? form.mailbox : 'Add an inbox'}>{form && <InboxForm inbox={form.id ? form : null} onClose={() => setForm(null)} />}</Modal>
    </section>
  )
}
