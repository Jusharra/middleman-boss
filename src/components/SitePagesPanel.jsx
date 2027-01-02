import { useMemo, useState } from 'react'
import { Check } from 'lucide-react'
import { PlanCities, PlanPages } from './WebsiteLaunchPanel'
import { useWriter } from './WebsiteCityPanel'
import { ArticlesPanel } from './WebsiteSeoPanel'
import PageFields, { Field } from './PageFields'
import { addTowns, removeCity, removePage, updateCity, LAUNCH, launchCity } from '../lib/cityPages'
import { planState } from '../lib/livePages'
import { checkLive } from '../lib/seoCheck'
import { brandFacts, brandFields, slugify, TITLE_MAX } from '../lib/siteGenerator'

const KINDS = { service: 'service page', location: 'location page', article: 'guide', extra: 'page' }
const known = (view) => view.keyword.trim() && view.city.trim() && /^[A-Z]{2}$/.test(view.state)

// The new pages need to know what the business does and where.
function Basics({ view, setView }) {
  const set = (key) => (value) => setView((old) => ({ ...old, [key]: key === 'state' ? value.toUpperCase().replace(/[^A-Z]/g, '') : value }))
  return <>
    <Field label="Main service, as people search it" value={view.keyword} onChange={set('keyword')} maxLength={120} placeholder="Appliance repair" />
    <div className="builder-pair"><Field label="Main city" value={view.city} onChange={set('city')} maxLength={80} /><Field label="State" value={view.state} onChange={set('state')} maxLength={2} placeholder="CA" /></div>
  </>
}

function NewList({ view, setView, pages, kind, open, current }) {
  const mine = pages.filter((page) => page.group === kind)
  const { empty, waiting } = planState(view, pages)
  if (!mine.length) return null
  return <><h4>New, not live yet</h4><ul className="builder-location-list">{mine.map((page) => <li key={page.id}>
    <button type="button" className="btn ghost" aria-pressed={page.id === current} onClick={() => open(page.id)}>{page.label}</button>
    <span className="muted">{empty.includes(page) ? 'Empty' : waiting.includes(page) ? 'Facts to check' : 'Ready'}</span>
    <button type="button" className="builder-remove-location" aria-label={`Remove ${page.label}`} onClick={() => { if (current === page.id) open(''); setView((old) => kind === 'location' ? removeCity(old, page.id) : removePage(old, page.id)) }}>Remove</button>
  </li>)}</ul></>
}

// Adds pages of one kind. `kind` is service, location, article or extra.
export function AddPages({ kind, view, setView, pages, niche, open, current }) {
  const [draft, setDraft] = useState({ title: '', text: '', state: '' })
  const set = (key) => (value) => setDraft((old) => ({ ...old, [key]: value }))
  const [error, setError] = useState('')
  const ready = known(view)
  const add = (event) => {
    event.preventDefault()
    const title = draft.title.trim()
    if (!slugify(title)) return
    const id = `${kind === 'service' ? 'service' : 'page'}-${crypto.randomUUID()}`
    if (kind === 'location') {
      const state = draft.state.trim().toUpperCase()
      if (!/^[A-Z]{2}$/.test(state)) return setError('Use the two letters of the state, such as CA.')
      if (slugify(`${title}-${state}`) === slugify(`${view.city}-${view.state}`)) return setError('That is the main city of this website already.')
      if (view.locations.some((item) => slugify(`${item.city}-${item.state}`) === slugify(`${title}-${state}`))) return setError('That city is on your list already.')
      setView((old) => addTowns(old, [{ city: title, state }], () => id))
    } else if (kind === 'service') {
      if (view.services.some((item) => slugify(item.title) === slugify(title))) return setError('This website already has that service.')
      setView((old) => ({ ...old, services: [...old.services, { id, title, text: draft.text.trim() }] }))
    } else setView((old) => ({ ...old, extraPages: [...old.extraPages, { id, title, text: draft.text.trim() }] }))
    setError('')
    setDraft({ title: '', text: '', state: draft.state })
    open(id)
  }
  return <section className="builder-add" aria-label={`Add a ${KINDS[kind]}`}>
    {kind !== 'article' && <NewList {...{ view, setView, pages, kind, open, current }} />}
    {!ready && <><p className="muted">Fill this in once, so HQ can plan and write new pages for this website.</p><Basics view={view} setView={setView} /></>}
    {ready && kind === 'service' && <PlanPages draft={view} setDraft={setView} niche={niche} />}
    {ready && kind === 'location' && <PlanCities draft={view} setDraft={setView} />}
    {ready && (kind === 'article'
      ? <ArticlesPanel draft={view} setDraft={setView} current={current} go={(section, id) => open(id === 'home' ? '' : id)} />
      : <form className="form" onSubmit={add}>
        <h4>Add a {KINDS[kind]}</h4>
        {kind === 'extra' && <div className="chips">{[['About us', 'Who we are, how we started and how we work'], ['Pricing', 'What changes the price of a job, and how to get an exact one'], ['Free estimates', 'What happens when a customer asks for an estimate'], ['Financing', 'Ways to pay over time'], ['Our work', 'Jobs we finished, with photos']].map(([title, text]) => <button type="button" className="chip" key={title} onClick={() => setDraft({ title, text, state: '' })}>{title}</button>)}</div>}
        {kind === 'location'
          ? <div className="builder-pair"><Field label="City" value={draft.title} onChange={set('title')} maxLength={80} required /><Field label="State" value={draft.state} onChange={set('state')} maxLength={2} required /></div>
          : <><Field label={kind === 'service' ? 'Service name' : 'Page name'} value={draft.title} onChange={set('title')} maxLength={90} required />
            <Field label="What it is about (optional)" value={draft.text} onChange={set('text')} multiline rows={2} maxLength={1200} placeholder="The AI writer uses this" /></>}
        {error && <p className="err" role="alert">{error}</p>}
        <button className="btn ghost">Add {KINDS[kind]}</button>
      </form>)}
  </section>
}

// Writes the new pages, and lists what has to be checked before they go live.
export function WritePages({ view, setView, pages, open, go }) {
  const { progress, error, run } = useWriter(view, setView)
  const { empty, waiting, ready } = planState(view, pages)
  const places = [launchCity(view), ...view.locations]
  const work = places.map((location) => ({ location, pages: empty.filter((page) => location.id === LAUNCH ? page.group !== 'location' : page.id === location.id) })).filter((item) => item.pages.length)
  const change = (id, part) => setView((old) => updateCity(old, id, part))
  return <>
    <p className="muted">HQ writes the new pages you add to this website. Pages that are already live are edited in Page content.</p>
    <Basics view={view} setView={setView} />
    <Field label="Areas you serve there" value={view.launch.areas || ''} onChange={(areas) => change(LAUNCH, { areas })} maxLength={600} placeholder="Neighborhoods and nearby towns" />
    <Field label="What you know about this city" value={view.launch.notes || ''} onChange={(notes) => change(LAUNCH, { notes })} multiline rows={3} maxLength={2000} placeholder="Older homes, hard water, which highways you cover" />
    {!pages.length && <><p>No new pages yet. Add one first:</p><div className="chips">{[['services', 'Service page'], ['locations', 'Location page'], ['articles', 'Guide'], ['extra', 'Other page']].map(([id, label]) => <button type="button" className="chip" key={id} onClick={() => go(id)}>{label}</button>)}</div></>}
    {empty.length > 0 && <button type="button" className="btn" disabled={!!progress || !known(view)} onClick={() => run(work)}>{progress || `Write ${empty.length} empty ${empty.length === 1 ? 'page' : 'pages'}`}</button>}
    {error && <p className="err" role="alert">{error}</p>}
    {pages.length > 0 && <ul className="builder-city-pages">{pages.map((page) => <li key={page.id}>
      <button type="button" onClick={() => open(page.id)}>{page.label}</button>
      <span className="muted">{empty.includes(page) ? 'Empty' : waiting.includes(page) ? 'Facts to check' : 'Ready to publish'}</span>
    </li>)}</ul>}
    {places.filter((place) => place.facts?.length).map((place) => <fieldset className="builder-facts" key={place.id}><legend>Check these facts{place.id === LAUNCH ? '' : ` about ${place.city}`}</legend>
      <p className="muted">Tick what is true. If something is wrong, fix it on the page, then tick it.</p>
      {place.facts.map((fact, index) => <label className="check" key={`${index}-${fact.text}`}><input type="checkbox" checked={fact.ok} onChange={(event) => { const ok = event.target.checked; change(place.id, { facts: place.facts.map((item, at) => at === index ? { ...item, ok } : item) }) }} /> {fact.text}</label>)}
    </fieldset>)}
    {ready.length > 0 && <p className="builder-success"><Check size={14} /> {ready.length} {ready.length === 1 ? 'page is' : 'pages are'} ready. Publish from Changes.</p>}
  </>
}

export function NewPageFields({ view, setView, page }) {
  const set = (key, value) => setView((old) => ({ ...old, pageContent: { ...old.pageContent, [page.id]: { ...old.pageContent?.[page.id], [key]: value } } }))
  return <><h4>{page.label}</h4><p className="muted">A new page at {page.path}. It gets this website’s own header, footer and look.</p>
    <PageFields value={view.pageContent?.[page.id]} heading={page.heading} set={set} /></>
}

export function BrandFacts({ facts, setFacts }) {
  return <>
    <p className="muted">Only type what is true. The facts show on the home page, and the AI writer uses them for new pages.</p>
    {brandFields.map(([key, label, hint]) => <Field key={key} label={label} value={facts[key] || ''} onChange={(value) => setFacts({ ...facts, [key]: value })} multiline={key === 'different' || key === 'opinion'} maxLength={key === 'different' || key === 'opinion' ? 600 : 240} placeholder={hint} />)}
    {brandFacts(facts).length === 0 && <p className="muted">Nothing shows until you fill in at least one.</p>}
  </>
}

// Reads the open page the way a search engine does.
export function LiveSeo({ html, path, name, guess, city, go }) {
  const [typed, setTyped] = useState(null)
  const search = typed ?? guess
  const result = useMemo(() => html ? checkLive(new DOMParser().parseFromString(html, 'text/html'), { search: search.trim() || name, city, path }) : null, [html, search, city, path, name])
  if (!result) return <p className="muted">Opening the page…</p>
  const open = result.checks.filter((item) => !item.ok)
  return <>
    <h4>{name}</h4>
    <Field label="What should people search to find this page?" value={search} onChange={setTyped} maxLength={120} />
    <p className="muted">{open.length ? `${open.length} ${open.length === 1 ? 'thing' : 'things'} to improve.` : 'Everything here looks right.'} Pick another page at the top.</p>
    <ul className="builder-seo-checks">{[...open, ...result.checks.filter((item) => item.ok)].map((item) => <li key={item.label} className={item.ok ? 'ok' : ''}>
      {item.ok ? <><Check size={13} /> {item.label}</> : <button type="button" className="builder-jump" onClick={() => go(item.section)}>{item.fix}</button>}
    </li>)}</ul>
    <p className="muted">Title: {result.title || 'none'} ({result.title.length} letters, up to about {TITLE_MAX} usually fit)</p>
    <details className="builder-outline"><summary>Headings on this page</summary>
      {['h1', 'h2', 'h3'].flatMap((tag) => result[tag].map((text, index) => <p key={`${tag}${index}`}><b>{tag.toUpperCase()}</b> {text}</p>))}
      <p className="muted">{result.words} words, {result.questions} questions, {result.links.length} links to other pages.</p>
    </details>
  </>
}
