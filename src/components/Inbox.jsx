import { useEffect, useState } from 'react'
import { Link, useSearchParams } from 'react-router-dom'
import { Check, ExternalLink, Pencil, Phone, Plus, RefreshCw, RotateCcw, Save, Send, Trash2 } from 'lucide-react'
import { useData } from '../lib/data'
import { COLORS, EMAIL_STATUSES, KINDS, MAIN, PROVIDERS, TAB_NAMES, byStatus, folderSteps, googleSteps, noAddress, summaryOf } from '../lib/inbox'
import { Badge, Modal, Tabs } from './ui'

const when = (d) => new Date(d).toLocaleString([], { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const Tag = ({ i }) => <span className="mailtag"><i style={{ background: i.color }} />{i.service}</span>

// Mail actions go to the server and then reload the page's data. In the preview they only change what is on screen.
function useMail() {
  const { live, load, change } = useData()
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const run = async (body, preview) => {
    setBusy(body.action)
    setErr('')
    try {
      if (!live) {
        if (preview) await change(preview)
        return {}
      }
      const res = await fetch('/api/inbox', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
      const out = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(out.error || 'That took too long or did not go through. Look in the mailbox before you try again')
      await load()
      if (out.warning) setErr(`${out.warning}.`)
      return out
    } catch (e) {
      setErr(`${e.message}.`)
      return null
    } finally {
      setBusy('')
    }
  }
  return { run, busy, err, setErr }
}

export function EmailCard({ e, showPartner = true }) {
  const { partners, inboxes, change, live } = useData()
  const { run, busy, err, setErr } = useMail()
  const [whole, setWhole] = useState(false)
  const inbox = inboxes.find((i) => i.id === e.inboxId)
  const [text, setText] = useState(null)
  const [asking, setAsking] = useState(false)
  const [note, setNote] = useState('')
  const edit = (part) => (d) => ({ emails: d.emails.map((x) => (x.id === e.id ? { ...x, ...part } : x)) })
  const save = (part, body) => change(edit(part), { id: e.id, ...body }).catch((x) => setErr(`Not saved. ${x.message}.`))
  const done = e.status === 'Done'
  const site = e.kind === 'site'
  const canReply = !done && e.email && !/^(no-?reply|do-?not-?reply|formresponses)/i.test(e.email)
  const start = e.reply || (inbox.sign ? `\n\nThanks,\n${inbox.sign}` : '')
  const ready = !busy && (text ?? start).trim() && (e.reply || (text ?? '').trim())
  const send = async () => {
    setAsking(false)
    await run({ action: 'send', id: e.id, text: text ?? start }, edit({ status: 'Waiting', reply: '', next: '', summary: 'You just replied. Waiting to hear back.', date: new Date().toISOString() }))
  }
  const draft = async () => {
    setNote('')
    if (await run({ action: 'draft', id: e.id, text: text ?? start })) setNote(live ? `Saved in the Drafts folder of ${inbox.mailbox}.` : `In the real version this is saved in the Drafts folder of ${inbox.mailbox}.`)
  }
  const link = (ev) => {
    const p = partners.find((x) => x.id === ev.target.value)
    if (p) save({ partnerId: p.id, partner: p.company }, { action: 'linkEmail', partnerId: p.id })
  }

  return (
    <div className="card form pitch email" style={{ borderLeft: `3px solid ${inbox.color}` }}>
      <div className="rowline">
        <div>
          <h3>{showPartner ? (e.partnerId ? <Link to={`/partners/${e.partnerId}`}>{e.partner}</Link> : e.name) : e.subject}</h3>
          <small>{[showPartner && (site ? `Request from ${e.site || 'your website'}` : e.subject), e.email || e.phone, when(e.date)].filter(Boolean).join(' · ')}</small>
        </div>
        <div className="tags"><Tag i={site ? { ...inbox, service: e.service || inbox.service } : inbox} /><Badge tone={site ? 'gold' : undefined}>{KINDS[e.kind].name}</Badge></div>
      </div>
      <p className="notes">{e.summary}</p>
      {e.message && e.message.replace(/\s+/g, ' ').trim() !== e.summary && <div><button type="button" className="textlink" onClick={() => setWhole(!whole)}>{whole ? 'Hide the email' : 'Read the email'}</button>{whole && <p className="notes whole">{e.message}</p>}</div>}
      {e.next && !done && <p className="tipline">Next: {e.next}</p>}
      {e.kind === 'partner' && !e.partnerId && !done && <label>Who is this?<select value="" onChange={link}><option value="">Link to a lead or partner</option>{partners.map((p) => <option key={p.id} value={p.id}>{p.company}</option>)}</select></label>}
      {canReply && <label>{e.reply ? 'Suggested reply' : 'Your reply'}, from {inbox.mailbox}<textarea rows={e.reply ? 11 : 5} value={text ?? start} onChange={(x) => { setText(x.target.value); setNote('') }} /></label>}
      <div className="row after">
        {site && !done && e.phone && <a className="btn" href={`tel:${e.phone}`}><Phone size={15} /> Call {e.phone}</a>}
        {canReply && !asking && <>
          <button type="button" className={'btn' + (site ? ' ghost' : '')} disabled={!ready} onClick={() => setAsking(true)}><Send size={15} /> {busy === 'send' ? 'Sending…' : 'Send'}</button>
          <button type="button" className="btn ghost" disabled={!ready} onClick={draft}><Save size={15} /> {busy === 'draft' ? 'Saving…' : 'Save as draft'}</button>
        </>}
        {asking && <>
          <span>Send this to {e.email} from <b>{inbox.mailbox}</b>?</span>
          <button type="button" className="btn" onClick={send}>Yes, send it</button>
          <button type="button" className="btn ghost" onClick={() => setAsking(false)}>Go back</button>
        </>}
        <span className="grow" />
        {!asking && <button type="button" className="btn ghost" onClick={() => save({ status: done ? 'Needs Reply' : 'Done' }, { action: 'markEmail', done: !done })}>{done ? <><RotateCcw size={15} /> Bring back</> : <><Check size={15} /> Done</>}</button>}
      </div>
      {note && <p className="muted">{note}</p>}
      {err && <div className="err">{err}</div>}
    </div>
  )
}

const BLANK = { provider: 'Gmail', mailbox: '', password: '', clientId: '', clientSecret: '', service: '', folder: 'HQ', show: Object.keys(KINDS), also: '', sign: '', offer: '' }

function InboxForm({ inbox, onClose }) {
  const { niches, inboxes, live } = useData()
  const { run, busy, err } = useMail()
  const [sure, setSure] = useState(false)
  const [google, setGoogle] = useState(!inbox || Boolean(inbox.google))
  const [byFolder, setByFolder] = useState(!inbox || Boolean(inbox.folder))
  const redirect = `${window.location.origin}/api/google/callback`
  const signIn = async () => {
    const out = await run({ ...sent, action: 'google' })
    if (out?.url) window.location.assign(out.url)
  }
  const [form, setForm] = useState({ ...BLANK, ...inbox })
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const toggle = (k) => setForm({ ...form, show: form.show.includes(k) ? form.show.filter((x) => x !== k) : [...form.show, k] })
  const viaGoogle = google && form.provider === 'Gmail'
  const how = PROVIDERS[form.provider]
  const sent = { ...form, folder: byFolder ? form.folder.trim() : '' }
  const save = async (e) => {
    e.preventDefault()
    if (viaGoogle && live && (!inbox || form.clientId || form.clientSecret)) return signIn()
    const { password: _, ...shown } = sent
    const done = await run({ ...sent, action: inbox ? 'edit' : 'add' }, (d) => ({
      inboxes: inbox ? d.inboxes.map((i) => (i.id === inbox.id ? { ...i, ...shown } : i))
        : [...d.inboxes, { ...shown, id: `i${Date.now()}`, on: true, checked: '', problem: '', color: COLORS[inboxes.length % COLORS.length] }],
    }))
    if (done) onClose(done.id || inbox?.id)
  }
  const remove = async () => {
    if (await run({ action: 'remove', id: inbox.id }, (d) => ({ inboxes: d.inboxes.filter((i) => i.id !== inbox.id), emails: d.emails.filter((e) => e.inboxId !== inbox.id) }))) onClose()
  }
  const secret = <label>{how.secret}<input type="password" autoComplete="off" required={live && !inbox} disabled={!live} placeholder={!live ? 'Turned off in this preview' : inbox ? 'Only if it changed' : ''} value={form.password} onChange={set('password')} />{live && <small>HQ encrypts it before saving and never shows it again.</small>}</label>
  const setup = <div className="msg"><b>Set this up once for this Gmail. After that, it is one click.</b><ol className="steps">{googleSteps(form.mailbox).map(([name, href, what], i) => <li key={what}>{href && <><a className="link" href={href} target="_blank" rel="noreferrer">{name} <ExternalLink size={13} /></a>{' '}</>}{what}{i === 1 && <input readOnly aria-label="Redirect address" value={redirect} onFocus={(e) => e.target.select()} />}</li>)}</ol></div>
  const keys = <>
    <label>Client ID<input autoComplete="off" required={live && !inbox} disabled={!live} placeholder="…apps.googleusercontent.com" value={form.clientId} onChange={set('clientId')} /></label>
    <label>Client secret<input type="password" autoComplete="off" required={live && !inbox} disabled={!live} value={form.clientSecret} onChange={set('clientSecret')} />{live && <small>HQ encrypts it before saving and never shows it again.</small>}</label>
  </>
  return (
    <form className="form" onSubmit={save}>
      {!inbox && <>
        <div className="chips">{Object.keys(PROVIDERS).map((p) => <button type="button" key={p} aria-pressed={form.provider === p} className={'chip' + (form.provider === p ? ' on' : '')} onClick={() => setForm({ ...form, provider: p })}>{p === 'Hostinger' ? 'My domain (Hostinger)' : p}</button>)}</div>
        <label>Email address<input required type="email" placeholder={how.hint} value={form.mailbox} onChange={set('mailbox')} /></label>
        {form.provider === 'Gmail' && <div className="chips">{[[true, 'Sign in with Google'], [false, 'App password']].map(([v, name]) => <button type="button" key={name} aria-pressed={google === v} className={'chip' + (google === v ? ' on' : '')} onClick={() => setGoogle(v)}>{name}</button>)}</div>}
        {viaGoogle ? <>{setup}{keys}</> : <>
        <div className="msg"><b>Get the password</b><ol className="steps">{how.steps.map((s) => <li key={s}>{s}</li>)}</ol><a className="link" href={how.where} target="_blank" rel="noreferrer">Open that page <ExternalLink size={13} /></a></div>
        {secret}</>}
      </>}
      <label>What is this inbox for?<input required list="mail-services" placeholder="Roadside Assistance" value={form.service} onChange={set('service')} /></label>
      <datalist id="mail-services"><option value={MAIN} />{niches.map((n) => <option key={n.id} value={n.name} />)}</datalist>
      <div className="chips">{[['Read one folder', form.folder || 'HQ'], ['Let HQ pick from my inbox', '']].map(([name, folder]) => <button type="button" key={name} aria-pressed={byFolder === Boolean(folder)} className={'chip' + (byFolder === Boolean(folder) ? ' on' : '')} onClick={() => { setByFolder(Boolean(folder)); if (folder) setForm({ ...form, folder }) }}>{name}</button>)}</div>
      {byFolder && <>
        <label>{form.provider === 'Gmail' ? 'Gmail label' : 'Folder'} HQ reads<input required maxLength="100" value={form.folder} onChange={set('folder')} /><small>HQ shows everything in it and never looks at the rest of your mail. If it doesn't exist yet, HQ makes it.</small></label>
        <div className="msg"><b>Then send the right emails there</b><ol className="steps">{folderSteps(form.provider, form.folder || 'it').map((s) => <li key={s}>{s}</li>)}</ol></div>
      </>}
      {!byFolder && <><fieldset className="only"><legend>Only show me</legend>
        {Object.entries(KINDS).map(([k, { name, what }]) => <label key={k}><input type="checkbox" checked={form.show.includes(k)} onChange={() => toggle(k)} /><span><b>{name}</b><small>{what}</small></span></label>)}
        <small>Everything else stays in your mailbox. HQ doesn't show it or save it.</small>
      </fieldset>
      <label>Always show emails that mention<input placeholder="Your LLC name, a website, a person" value={form.also} onChange={set('also')} /><small>Optional. Put commas between names. Website form emails already come in with Site requests ticked.</small></label></>}
      <label>Sign emails as<input placeholder="Your name, business name" value={form.sign} onChange={set('sign')} /></label>
      <label>How should outreach sound for this service?<textarea rows="4" placeholder="What you offer them, what matters in this industry, anything to never say" value={form.offer} onChange={set('offer')} /></label>
      {inbox && (inbox.google ? <>{live && <div><button type="button" className="btn ghost" disabled={Boolean(busy)} onClick={signIn}>Sign in with Google again</button></div>}<details><summary>Replace the client ID and secret</summary>{setup}{keys}</details></> : secret)}
      {err && <div className="err">{err}</div>}
      {sure ? <div className="row">
        <span>Remove {inbox.mailbox} and its emails from HQ? Your mailbox itself stays as it is.</span>
        <button type="button" className="btn" disabled={Boolean(busy)} onClick={remove}>{busy ? 'Removing…' : 'Yes, remove it'}</button><button type="button" className="btn ghost" disabled={Boolean(busy)} onClick={() => setSure(false)}>Go back</button>
      </div> : <div className="row">
        <button type="button" className="btn ghost" disabled={Boolean(busy)} onClick={() => onClose()}>Go back</button><button className="btn" disabled={Boolean(busy) || (!byFolder && !form.show.length && !form.also.trim())}>{busy ? (form.password ? 'Checking the password…' : 'Saving…') : inbox ? 'Save' : viaGoogle ? 'Continue to Google' : 'Connect inbox'}</button>
        {inbox && <><span className="grow" /><button type="button" className="btn ghost" onClick={() => setSure(true)}><Trash2 size={15} /> Remove</button></>}
      </div>}
    </form>
  )
}

export default function Inbox() {
  const { emails, inboxes, partners, live } = useData()
  const { run, busy, err } = useMail()
  const [tab, setTab] = useState('')
  const [only, setOnly] = useState('')
  const [kind, setKind] = useState('')
  const [form, setForm] = useState(null)
  const chosen = inboxes.find((i) => i.id === only)
  const visible = emails.filter((e) => inboxes.some((i) => i.id === e.inboxId && (i.show.includes(e.kind) || i.also || i.folder)))
  const here = visible.filter((e) => !chosen || e.inboxId === chosen.id)
  const groups = byStatus(here.filter((e) => !kind || e.kind === kind))
  const shown = tab || EMAIL_STATUSES.find((s) => groups[s].length) || 'Needs Reply'
  const missing = noAddress(partners)
  const waiting = (id) => visible.filter((e) => e.status === 'Needs Reply' && (!id || e.inboxId === id)).length
  const boxes = inboxes.filter((i) => !chosen || i.id === chosen.id)
  const closeForm = (id) => { setForm(null); if (live && id) run({ action: 'check', id }) }
  // Google sends you back with the new inbox's id, so its email is read right away.
  const [query, setQuery] = useSearchParams()
  const connected = query.get('connected')
  useEffect(() => {
    if (!connected || !live) return
    setQuery({}, { replace: true })
    run({ action: 'check', id: connected })
  }, [connected, live]) // eslint-disable-line react-hooks/exhaustive-deps
  const Pick = ({ id, color, title, sub }) => (
    <button type="button" className={'mailbox' + (only === id ? ' on' : '')} aria-pressed={only === id} onClick={() => { setOnly(id); setKind(''); setTab('') }}>
      <i style={{ background: color }} /><span><b>{title}</b><small>{sub}</small></span>{!!waiting(id) && <em>{waiting(id)}</em>}
    </button>
  )

  return (
    <section className="inbox">
      <div className="rowline"><h2>Business email</h2><div className="row">{live && !!inboxes.length && <button type="button" className="btn ghost" disabled={Boolean(busy)} onClick={() => run({ action: 'check', id: only })}><RefreshCw size={15} /> {busy ? 'Checking…' : 'Check now'}</button>}<button type="button" className="btn add" onClick={() => setForm({})}><Plus size={16} /> Add an inbox</button></div></div>
      {err && <div className="err">{err}</div>}
      {!inboxes.length && <div className="card muted">No inbox connected yet. Add one for each service, or for your main business. HQ shows only business email: website requests, partners, and mail about the business.</div>}
      {!!inboxes.length && <div className="mail">
        <nav className="mailboxes" aria-label="Your inboxes">
          <Pick id="" color="#fff" title="All inboxes" sub={`${inboxes.length} connected`} />
          {inboxes.map((i) => <Pick key={i.id} id={i.id} color={i.color} title={i.service} sub={i.mailbox} />)}
        </nav>
        <div className="mailmain">
          <div className="card">
            <div className="rowline"><h3>{chosen ? chosen.service : 'Summary'}</h3>{chosen && <button type="button" className="textlink" onClick={() => setForm(chosen)}><Pencil size={13} /> Edit this inbox</button>}</div>
            {boxes.map((i) => <p key={i.id} className="notes">{!chosen && <Tag i={i} />}{i.problem ? <span className="redtxt">{i.problem}.</span> : !i.checked && busy === 'check' ? 'Reading this inbox for the first time…' : `${summaryOf(visible.filter((e) => e.inboxId === i.id))}.`}</p>)}
            {!chosen && <small className="muted">Only business email shows here. Personal mail, receipts and newsletters stay in your mailbox.</small>}
            {chosen?.checked && <small className="muted">{chosen.folder ? `Reads only ${chosen.folder}. ` : ''}Checked {when(chosen.checked)}</small>}
            {!chosen && !!missing.length && <p className="tipline">{missing.length} businesses have no email address saved, so their messages can't be matched yet.</p>}
          </div>
          <div className="chips">{[['', 'All business email'], ...Object.entries(KINDS).filter(([k]) => !chosen || chosen.show.includes(k) || here.some((e) => e.kind === k)).map(([k, v]) => [k, v.name])].map(([k, name]) => <button type="button" key={k} aria-pressed={kind === k} className={'chip' + (kind === k ? ' on' : '')} onClick={() => { setKind(k); setTab('') }}>{name} ({here.filter((e) => (!k || e.kind === k) && e.status !== 'Done').length})</button>)}</div>
          <Tabs value={shown} onChange={setTab} options={EMAIL_STATUSES.map((s) => [s, `${TAB_NAMES[s]} (${groups[s].length})`])} />
          <div className="pitches">{groups[shown].map((e) => <EmailCard key={e.id + e.status} e={e} />)}</div>
          {!groups[shown].length && <div className="card muted">Nothing here right now.</div>}
        </div>
      </div>}
      <Modal open={Boolean(form)} onClose={() => setForm(null)} title={form?.id ? form.mailbox : 'Add an inbox'}>{form && <InboxForm inbox={form.id ? form : null} onClose={closeForm} />}</Modal>
    </section>
  )
}
