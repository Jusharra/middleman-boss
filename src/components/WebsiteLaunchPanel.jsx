import { useEffect, useRef, useState } from 'react'
import { Check, ExternalLink } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Modal } from './ui'
import { loadCities, nearby } from '../lib/cities'
import { addTowns, cityWork, launchCheck, LOCATION_TARGET } from '../lib/cityPages'
import { hqRequest } from '../lib/draftSync'
import { articlesOf } from '../lib/articles'
import { addPlan, planFor } from '../lib/nichePlans'
import { brandFacts } from '../lib/siteGenerator'
import { useData } from '../lib/data'
import { inboxFor } from '../lib/inbox'

const demo = import.meta.env.MODE === 'preview'

// Adds the niche's service pages: from HQ's own list when it has one, otherwise from the AI writer.
export function PlanPages({ draft, setDraft, niche }) {
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const known = planFor(draft.keyword) || planFor(niche?.name)
  const missing = known ? addPlan(draft, known).services.length - draft.services.length : 0
  if (known ? !missing : draft.services.length >= 15) return null

  async function plan() {
    setBusy(true)
    setError('')
    try {
      const services = known || (await hqRequest('/api/city-copy', {
        action: 'plan', keyword: draft.keyword, industry: [niche?.industry, niche?.category].filter(Boolean).join(', '), have: draft.services.map((service) => service.title),
      })).services
      setDraft((old) => old.id === draft.id ? addPlan(old, services) : old)
    } catch (failure) { setError(failure.message) } finally { setBusy(false) }
  }

  return <>
    <button type="button" className="btn" disabled={busy || (demo && !known)} onClick={plan}>{busy ? 'Planning pages…' : known ? `Add ${missing} ${missing === 1 ? 'page' : 'pages'} for this niche` : 'Plan the service pages'}</button>
    {error && <p className="err" role="alert">{error}</p>}
  </>
}

// Towns around the launch city that do not have a page yet. Each one added gets its own page.
export function PlanCities({ draft, setDraft }) {
  const [all, setAll] = useState(null)
  useEffect(() => { loadCities().then(setAll, () => {}) }, [])
  if (!all) return null
  const have = new Set([draft.city, ...(draft.locations || []).map((item) => item.city)].map((city) => city.toLowerCase()))
  const towns = nearby(all, draft, have.size + 12).filter((town) => !have.has(town.city.toLowerCase()))
  const short = Math.min(towns.length, LOCATION_TARGET - 1 - (draft.locations?.length || 0))
  const add = (list) => setDraft((old) => old.id === draft.id ? addTowns(old, list) : old)
  if (!towns.length) return null
  return <div className="builder-towns">
    {short > 0 && <button type="button" className="btn" onClick={() => add(towns.slice(0, short))}>Add {short} nearby {short === 1 ? 'city' : 'cities'}</button>}
    <p className="muted">Near {draft.city}. Click one to add its page.</p>
    <div className="chips">{towns.slice(0, 12).map((town) => <button type="button" className="chip" key={town.city} onClick={() => add([town])}>{town.city} · {town.people.toLocaleString()} · {town.miles} mi</button>)}</div>
  </div>
}

function Step({ done, title, children }) {
  return <li className={done ? 'done' : ''}><span aria-hidden="true">{done && <Check size={13} />}</span><div><b>{title}</b>{children}</div></li>
}

export default function WebsiteLaunchPanel({ draft, setDraft, niche, go, saveNow, conflict }) {
  const { load, inboxes } = useData()
  const email = draft.requestEmail || inboxFor({ name: draft.name, niches: [niche] }, inboxes)?.mailbox || ''
  const [connected, setConnected] = useState(null)
  const [token, setToken] = useState('')
  const [busy, setBusy] = useState('')
  const [error, setError] = useState('')
  const [confirm, setConfirm] = useState('')
  const [result, setResult] = useState(null)
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  useEffect(() => { if (!demo) hqRequest('/api/site-publish').then((data) => { if (alive.current) setConnected(data.connected) }, () => {}) }, [])

  const { pages, stops, notes } = launchCheck(draft)
  const work = cityWork(draft)
  const empty = work.reduce((sum, item) => sum + item.unwritten.length, 0)
  const facts = work.reduce((sum, item) => sum + item.facts, 0)
  const cities = 1 + (draft.locations?.length || 0)

  async function connect(event) {
    event.preventDefault()
    setBusy('connect')
    setError('')
    try {
      await hqRequest('/api/site-publish', { action: 'connect', token })
      setConnected(true)
      setToken('')
    } catch (failure) { setError(failure.message) } finally { setBusy('') }
  }

  async function publish(replace) {
    setBusy('publish')
    setError('')
    try {
      const version = await saveNow()
      const live = await hqRequest('/api/site-publish', { action: 'publish', id: draft.id, version, replace })
      if (!alive.current) return
      setConfirm('')
      setResult({ ...live, state: 'building' })
      load()
      for (let turn = 0; turn < 24 && alive.current; turn++) {
        await new Promise((resolve) => setTimeout(resolve, 5000))
        const { state } = await hqRequest(`/api/site-publish?deploy=${live.deploy}`).catch(() => ({ state: 'building' }))
        if (alive.current) setResult((old) => ({ ...old, state }))
        if (state !== 'building') break
      }
    } catch (failure) {
      if (!alive.current) return
      if (failure.edited) setConfirm('replace')
      else { setConfirm(''); setError(failure.message) }
    } finally { if (alive.current) setBusy('') }
  }

  const jump = (item) => <button type="button" className="builder-jump" onClick={() => go(item.section, item.pageId)}>{item.text}</button>
  return <section className="builder-launch" aria-label="Launch">
    <ol className="builder-launch-steps">
      <Step done={draft.services.length >= 10} title={`Plan the service pages (${draft.services.length})`}>
        <PlanPages draft={draft} setDraft={setDraft} niche={niche} />
        <button type="button" className="builder-jump" onClick={() => go('services')}>See or change them</button>
      </Step>
      <Step done={cities >= LOCATION_TARGET} title={`Plan the location pages (${cities})`}>
        <button type="button" className="builder-jump" onClick={() => go('locations')}>{cities < LOCATION_TARGET ? 'Add nearby cities' : 'See or change them'}</button>
        <button type="button" className="builder-jump" onClick={() => go('extra')}>Add any other page</button>
      </Step>
      <Step done={articlesOf(draft).length >= 5} title={`Plan the guides (${articlesOf(draft).length})`}>
        <p className="muted">Answers to the longer questions people type into Google.</p>
        <button type="button" className="builder-jump" onClick={() => go('articles')}>Choose guides</button>
      </Step>
      <Step done={brandFacts(draft.brand).length >= 3} title="Fill in the brand facts">
        <p className="muted">True details about the business, so this site does not read like any other.</p>
        <button type="button" className="builder-jump" onClick={() => go('brand')}>Open brand facts</button>
      </Step>
      <Step done={!empty && !facts} title="Write the pages and check the facts">
        <p className="muted">{empty ? `${empty} ${empty === 1 ? 'page' : 'pages'} to write` : 'All written'}{facts ? `, ${facts} ${facts === 1 ? 'fact' : 'facts'} to check` : ''}.</p>
        <button type="button" className="builder-jump" onClick={() => go('write')}>{empty ? 'Write pages' : 'Check them'}</button>
        <button type="button" className="builder-jump" onClick={() => go('seo')}>SEO check</button>
      </Step>
      <Step title="Publish">
        {stops.length > 0 && <><p className="muted">Needed first:</p><ul>{stops.map((item) => <li key={item.text}>{jump(item)}</li>)}</ul></>}
        {notes.length > 0 && <><p className="muted">Good to know:</p><ul>{notes.map((item) => <li key={item.text}>{jump(item)}</li>)}</ul></>}
        <p className="muted">{email ? `Form requests go to ${email} and to Clients.` : 'Form requests go to Clients. There is no Outreach inbox for this service yet, so no email gets them.'} <button type="button" className="builder-jump" onClick={() => go('tracking')}>Change</button></p>
        {demo ? <p className="muted">Publishing works in the real HQ, not in this demo.</p> : connected === false
          ? <form className="form" onSubmit={connect}>
            <p className="muted">Connect Netlify once. In Netlify, open <a href="https://app.netlify.com/user/applications#personal-access-tokens" target="_blank" rel="noreferrer">Personal access tokens</a>, press New access token, and paste it here. HQ stores it encrypted.</p>
            <label>Netlify token<input type="password" autoComplete="off" value={token} onChange={(event) => setToken(event.target.value)} required /></label>
            <button className="btn" disabled={busy === 'connect'}>{busy === 'connect' ? 'Checking…' : 'Connect Netlify'}</button>
          </form>
          : <button type="button" className="btn" disabled={!connected || !!busy || stops.length > 0 || conflict} onClick={() => setConfirm('publish')}>Publish {pages.length} pages</button>}
        {error && <p className="err" role="alert">{error}</p>}
        {result && <div className="builder-release-result">
          <p role="status">{result.state === 'ready' ? `Live with ${result.pages} pages.` : result.state === 'failed' ? 'Netlify could not finish this publish. Try again.' : 'Uploaded. Netlify is putting it online…'}</p>
          {result.requests?.warning && <p className="err" role="alert">{result.requests.warning}</p>}
          {result.state === 'ready' && <a className="btn ghost builder-icon-button" href={result.url} target="_blank" rel="noreferrer">Open the website <ExternalLink size={13} /></a>}
          <Link className="textlink" to={`/websites/${result.siteId}/edit`}>Change it later in Quick Edit</Link>
        </div>}
      </Step>
    </ol>
    <Modal open={!!confirm} onClose={() => !busy && setConfirm('')} title={confirm === 'replace' ? 'Replace your Quick Edit changes?' : `Publish ${draft.name}?`}>
      <p>{confirm === 'replace'
        ? 'You changed this site in Quick Edit after it went live. Publishing this draft replaces those changes. Undo last publish in Quick Edit brings them back.'
        : `This puts ${pages.length} pages online for anyone to see, adds the site to your Websites page, and sends its quote requests to Clients.`}</p>
      <div className="row"><button className="btn" disabled={!!busy} onClick={() => publish(confirm === 'replace')}>{busy ? 'Publishing…' : confirm === 'replace' ? 'Replace them' : 'Publish now'}</button><button className="btn ghost" disabled={!!busy} onClick={() => setConfirm('')}>Cancel</button></div>
    </Modal>
  </section>
}
