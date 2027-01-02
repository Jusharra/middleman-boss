import { useEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { applyCopy, cityIssues, cityPages, copyRequest, isHeldBack, LAUNCH, sampleCopy, unwrittenPages, updateCity, WRITE_BATCH } from '../lib/cityPages'

const demo = import.meta.env.MODE === 'preview'

async function requestCopy(request) {
  if (demo) return sampleCopy(request)
  const response = await fetch('/api/city-copy', {
    method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(request),
  })
  const data = await response.json().catch(() => null)
  if (!response.ok || !data?.pages) throw new Error(data?.error || 'HQ could not reach the writer. Try again.')
  return data
}

export function CityStatus({ draft, location }) {
  if (!location.servicePages && !location.review) return null
  return isHeldBack(draft, location)
    ? <span className="muted">Not in the site yet</span>
    : <span className="builder-success"><Check size={13} />Approved</span>
}

export default function WebsiteCityPanel({ draft, setDraft, location, onOpenPage }) {
  const [progress, setProgress] = useState('')
  const [error, setError] = useState('')
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const change = (update) => setDraft((old) => old.id === draft.id ? update(old) : old)

  const launch = location.id === LAUNCH
  if (!launch && !location.servicePages && !location.review) return <div className="builder-service">
    <p className="muted">{location.city} has one page. Give it a page for each service too.</p>
    <button type="button" className="btn ghost" onClick={() => change((old) => updateCity(old, location.id, { servicePages: true, approved: false, facts: [] }))}>Add service pages for {location.city}</button>
  </div>

  const pages = cityPages(draft, location.id)
  const unwritten = unwrittenPages(draft, location.id)
  const issues = cityIssues(draft, location)
  const held = isHeldBack(draft, location)
  const field = (key) => (event) => { const { value } = event.target; change((old) => updateCity(old, location.id, { [key]: value })) }

  async function write() {
    setError('')
    // Follows the copy written so far, so each batch knows which openings are taken.
    let working = draft
    const total = unwritten.length
    const batches = Array.from({ length: Math.ceil(total / WRITE_BATCH) }, (_, index) => unwritten.slice(index * WRITE_BATCH, (index + 1) * WRITE_BATCH))
    let done = 0
    try {
      // The first batch sets the tone. After that, three at a time.
      for (let at = 0; at < batches.length && alive.current; at += at ? 3 : 1) {
        setProgress(`Written ${done} of ${total}. Keep this page open…`)
        const start = working
        const results = await Promise.allSettled(batches.slice(at, at + (at ? 3 : 1)).map(async (pages) => {
          const copy = await requestCopy(copyRequest(start, location, pages))
          working = applyCopy(working, location.id, copy)
          done += pages.length
          change((old) => applyCopy(old, location.id, copy))
        }))
        const failed = results.find((result) => result.status === 'rejected')
        if (failed) throw failed.reason
      }
    } catch (failure) {
      if (alive.current) setError(failure.message)
    } finally {
      if (alive.current) setProgress('')
    }
  }

  return <section className="builder-service builder-city" aria-label={launch ? 'Write your pages' : `${location.city} pages`}>
    <h4>{launch ? `Write the pages for ${location.city}` : `${location.city}, ${location.state}`}</h4>
    <label>Areas you serve there<input value={location.areas || ''} onChange={field('areas')} maxLength={600} placeholder="Neighborhoods and nearby towns" /></label>
    <label>What you know about this city<textarea rows={3} value={location.notes || ''} onChange={field('notes')} maxLength={2000} placeholder="Older homes, hard water, which highways you cover" /></label>
    {unwritten.length > 0 && <button type="button" className="btn" disabled={!!progress} onClick={write}>{progress || `Write ${unwritten.length} ${unwritten.length === 1 ? 'page' : 'pages'} for ${location.city}`}</button>}
    {error && <p className="err" role="alert">{error}</p>}
    <ul className="builder-city-pages">{pages.map((page) => <li key={page.id}>
      <button type="button" onClick={() => onOpenPage(page.id, page.id === 'home' ? 'homepage' : 'pageContent')}>{page.id === 'home' ? 'Homepage' : page.group === 'location' ? `${location.city} page` : page.service.title}</button>
      <span className="muted">{unwritten.some((item) => item.id === page.id) ? 'Empty' : 'Written'}</span>
    </li>)}</ul>
    <p className="muted">To have a page written again, clear its introduction, coverage and FAQ first.</p>
    {location.facts?.length > 0 && <fieldset className="builder-facts"><legend>Check these facts</legend>
      <p className="muted">Tick what is true. If something is wrong, fix it on the page, then tick it.</p>
      {location.facts.map((fact, index) => <label className="check" key={`${index}-${fact.text}`}><input type="checkbox" checked={fact.ok} onChange={(event) => {
        const ok = event.target.checked
        change((old) => updateCity(old, location.id, { facts: location.facts.map((item, at) => at === index ? { ...item, ok } : item) }))
      }} /> {fact.text}</label>)}
    </fieldset>}
    {!launch && !location.servicePages && <button type="button" className="btn ghost" onClick={() => change((old) => updateCity(old, location.id, { servicePages: true, approved: false }))}>Add a page for each service in {location.city}</button>}
    {launch ? null : held
      ? <>
        {issues.length > 0 && <p className="muted">Before you can approve: {issues.join('. ')}.</p>}
        <button type="button" className="btn" disabled={issues.length > 0 || !!progress} onClick={() => change((old) => updateCity(old, location.id, { approved: true }))}>Approve {location.city}</button>
      </>
      : <><p className="builder-success"><Check size={14} />Approved. {location.city} is part of the site.</p>
        <button type="button" className="btn ghost" onClick={() => change((old) => updateCity(old, location.id, { approved: false }))}>Take {location.city} back out</button></>}
  </section>
}
