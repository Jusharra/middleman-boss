import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { Badge } from './ui'
import { useData } from '../lib/data'
import { hqRequest } from '../lib/draftSync'

const demo = import.meta.env.MODE === 'preview'
const sample = { connected: true, sites: [{ id: '1', name: 'Roadside sample', match: 'roadside.sample@gmail.com', found: true, forms: 1, requests: 2, on: true, email: 'roadside.sample@gmail.com' }, { id: '2', name: 'Plumbing sample', match: 'plumbing.sample@yahoo.com', found: true, forms: 1, requests: 0, on: false, email: '' }, { id: '3', name: 'Pest control sample', match: '', found: true, forms: 1, requests: 0, on: false, email: '' }] }
const OTHER = 'other'

// The inboxes from Outreach, or any other address. `match` is the inbox HQ found for this website's service.
export function RequestEmail({ label, value, match = '', onChange, disabled }) {
  const { inboxes } = useData()
  const known = inboxes.map((inbox) => inbox.mailbox)
  const [typing, setTyping] = useState(Boolean(value) && !known.includes(value))
  return <div className="form">
    <label>{label}<select disabled={disabled} value={typing ? OTHER : value} onChange={(event) => {
      const next = event.target.value
      setTyping(next === OTHER)
      onChange(next === OTHER ? '' : next)
    }}>
      <option value="">{match ? `Its own inbox: ${match}` : 'No email, Clients only'}</option>
      {inboxes.filter((inbox) => inbox.mailbox !== match).map((inbox) => <option key={inbox.id} value={inbox.mailbox}>{inbox.service}: {inbox.mailbox}</option>)}
      <option value={OTHER}>Another email</option>
    </select></label>
    {typing && <label>Email address<input type="email" value={value} onChange={(event) => onChange(event.target.value)} maxLength={200} disabled={disabled} /></label>}
  </div>
}

function status({ found, forms, requests, on, email }) {
  if (!found) return 'Not found in your Netlify account'
  if (!forms && !on) return 'Netlify has not seen a form on it yet. Connecting it switches forms on'
  const count = `${requests} ${requests === 1 ? 'request' : 'requests'} so far`
  return !on ? `${count}. HQ does not get them yet` : `${forms ? count : 'Netlify has not seen a form on it yet'}. ${email ? `Goes to ${email} and Clients` : 'Goes to Clients only'}`
}

function SiteRow({ site, disabled, busy, save }) {
  // The matching inbox is filled in, so one press connects it.
  const start = site.email || ''
  const [email, setEmail] = useState(start)
  const target = email || site.match
  return <div className="request-site">
    <div className="rowline"><div><b>{site.name}</b><small>{status(site)}</small></div>{site.on && <Badge tone={site.email ? 'green' : 'gold'}>{site.email ? 'On' : 'No email yet'}</Badge>}</div>
    {site.found && <>
      <RequestEmail label={`Where ${site.name} sends its requests`} value={email === site.match ? '' : email} match={site.match} onChange={setEmail} disabled={disabled} />
      {!site.match && !email && <p className="muted">No inbox for this service yet. <Link className="textlink" to="/outreach">Add one in Outreach</Link>, and HQ picks it for this site.</p>}
      {(!site.on || target !== site.email) && <button className="btn" disabled={disabled} onClick={() => save(site, target)}>{busy ? 'Saving…' : target ? `Send to ${target}` : 'Send to Clients only'}</button>}
    </>}
  </div>
}

// The same setting inside Quick Edit, for the one website that is open.
export function SiteRequest({ siteId, onSite }) {
  const [data, setData] = useState(null)
  const [busy, setBusy] = useState(false)
  const [note, setNote] = useState('')
  const load = () => hqRequest('/api/site-forms').then(setData)
  useEffect(() => { load().catch((failure) => setNote(failure.message)) }, [siteId])
  const site = data?.sites.find((item) => item.id === siteId)
  useEffect(() => { if (site) onSite?.(site) }, [site])
  async function save(target, email) {
    setBusy(true)
    setNote('')
    try {
      const { warning } = await hqRequest('/api/site-forms', { action: 'set', site: target.id, email })
      setNote(warning || (email ? `Requests now go to ${email} and to Clients.` : 'Requests now go to Clients.'))
      await load()
    } catch (failure) { setNote(failure.message) } finally { setBusy(false) }
  }
  return <section className="builder-service"><h4>Where its form requests go</h4>
    {!data && !note && <p className="muted">Checking…</p>}
    {data && !data.connected && <p className="muted">Connect Netlify once under Go live at the top of the Website Builder to set this.</p>}
    {site && <SiteRow key={`${site.id}:${site.email}`} site={site} disabled={busy} busy={busy} save={save} />}
    {note && <p className="muted" role="status">{note}</p>}
    <p className="muted">This saves right away. It is private and separate from the email customers see.</p>
  </section>
}

// Websites HQ does not get requests from yet. Netlify may not have seen their form, because connecting is what switches forms on.
const waiting = (sites = []) => sites.filter((site) => site.found && !site.on)

// Each website's forms go to the inbox of its own service.
export default function WebsiteRequests({ live }) {
  const [data, setData] = useState(demo ? sample : null)
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const real = live && !demo
  const load = () => hqRequest('/api/site-forms').then(setData)
  useEffect(() => { if (real) load().catch((failure) => setError(failure.message)) }, [real])

  async function save(site, email) {
    setBusy(site.id)
    setError('')
    setNote('')
    try {
      const { warning } = await hqRequest('/api/site-forms', { action: 'set', site: site.id, email })
      if (warning) setError(warning)
      else setNote(email ? `${site.name} now sends its requests to ${email} and to Clients. Netlify may first send that inbox an email with a Confirm button.` : `${site.name} now sends its requests to Clients.`)
      await load()
    } catch (failure) { setError(failure.message) } finally { setBusy('') }
  }

  // One after the other, so a website that fails does not stop the rest.
  async function connectAll() {
    setBusy('all')
    setError('')
    setNote('')
    const done = []
    const problems = []
    let mailed = false
    for (const site of waiting(data.sites)) {
      try {
        const { email, warning } = await hqRequest('/api/site-forms', { action: 'set', site: site.id, email: site.match })
        done.push(`${site.name} (${email ? `${email} and Clients` : 'Clients only'})`)
        if (email) mailed = true
        if (warning) problems.push(`${site.name}: ${warning}`)
      } catch (failure) { problems.push(`${site.name}: ${failure.message}`) }
    }
    if (done.length) setNote(`Connected: ${done.join(', ')}.${mailed ? ' Netlify may first send an inbox an email with a Confirm button.' : ''}`)
    setError(problems.join(' '))
    await load().catch((failure) => setError([...problems, failure.message].join(' ')))
    setBusy('')
  }
  const left = waiting(data?.sites)

  return <div className="card reveal" id="website-requests">
    <h3>Website forms</h3>
    <p>Every website has its own email. HQ picks the inbox from Outreach that matches the site's service. Each request also becomes a new lead in Clients, and your websites never show these emails.</p>
    {note && <p role="status">{note}</p>}
    {error && <p className="err" role="alert">{error}</p>}
    {data && !data.connected && <p className="muted">Connect Netlify once under Go live at the top of the Website Builder. Then your websites show here.</p>}
    {left.length > 0 && <div><button className="btn" disabled={!real || !!busy} onClick={connectAll}>{busy === 'all' ? 'Connecting…' : left.length === 1 ? `Connect ${left[0].name}` : `Connect all ${left.length} websites`}</button><p className="muted">Each one uses its matching Outreach inbox. Without one, its requests go to Clients only until you add it.</p></div>}
    {data?.sites.map((site) => <SiteRow key={`${site.id}:${site.email}`} site={site} disabled={!real || !!busy} busy={busy === site.id} save={save} />)}
  </div>
}
