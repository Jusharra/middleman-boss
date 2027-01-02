import { useState } from 'react'
import { hqRequest } from '../lib/draftSync'
import { autoLook, isShown, LOOKS, MAX_PROJECTS, MAX_REVIEWS } from '../lib/proof'
import PhotoField from './PhotoField'

const day = () => new Date().toLocaleDateString('en-US', { month: 'short', day: 'numeric', year: 'numeric' })
const samples = { place: { title: 'Sample Partner Co', rating: 4.8, count: 37 }, reviews: [
  { id: 'sample-1', name: 'Sample customer 1', stars: 5, date: '2 weeks ago', text: 'Sample review. In the real HQ you see what customers wrote on Google.', link: '' },
  { id: 'sample-2', name: 'Sample customer 2', stars: 4, date: 'a month ago', text: 'Another sample review, so you can see how two of them look together.', link: '' },
] }

export function LookSelect({ value, site, home, onChange }) {
  return <label>How customers see it<select value={value || ''} onChange={(event) => onChange(event.target.value)}>
    <option value="">Automatic: {LOOKS[autoLook(site, home)].toLowerCase()}</option>
    {Object.entries(LOOKS).map(([id, label]) => <option key={id} value={id}>{label}</option>)}
  </select></label>
}

// Before and after jobs. `pages` are the places a job can show; the first is the home page.
export function ProjectsPanel({ projects, pages, site, setProjects, shown = {}, keepPhoto }) {
  const edit = (id, part) => setProjects((list) => list.map((item) => item.id === id ? { ...item, ...(typeof part === 'function' ? part(item) : part) } : item))
  return <fieldset className="builder-service"><legend>Before and after jobs</legend>
    <p className="muted">Real jobs by you or your partner. Both photos get this website’s logo or name on them.</p>
    {projects.map((item, index) => {
      const home = item.pages.includes(pages[0]?.id)
      const where = pages.filter((page) => item.pages.includes(page.id))
      const photo = (side) => async (data) => { const src = data && keepPhoto ? await keepPhoto(data) : data; edit(item.id, { [side]: src }) }
      return <div className="builder-block" key={item.id}>
        <label>Job {index + 1}<input value={item.title} maxLength={240} placeholder="Custom cabinets in Santa Clarita" onChange={(event) => edit(item.id, { title: event.target.value })} /></label>
        <PhotoField label={`Before photo, job ${index + 1}`} assetKey={`job-${item.id}-before`} value={item.before} show={shown[item.before]} onChange={photo('before')} />
        <PhotoField label={`After photo, job ${index + 1}`} assetKey={`job-${item.id}-after`} value={item.after} show={shown[item.after]} onChange={photo('after')} />
        {!isShown(item) && <p className="muted">This job shows once both photos are in.</p>}
        <label>What it was like before<textarea rows={2} maxLength={800} value={item.beforeText} placeholder="Open wall, rough-in plumbing" onChange={(event) => edit(item.id, { beforeText: event.target.value })} /></label>
        <label>What it is like after<textarea rows={2} maxLength={800} value={item.afterText} placeholder="New cabinets, sink and counter" onChange={(event) => edit(item.id, { afterText: event.target.value })} /></label>
        <label>More about the job (optional)<textarea rows={2} maxLength={800} value={item.text || ''} onChange={(event) => edit(item.id, { text: event.target.value })} /></label>
        <label>Work done by (optional)<input value={item.by} maxLength={120} placeholder="Partner’s business name" onChange={(event) => edit(item.id, { by: event.target.value })} /></label>
        <LookSelect value={item.look} site={site} home={home} onChange={(look) => edit(item.id, { look })} />
        <details className="builder-where"><summary>Shows on: {where.length ? where.map((page) => page.label).join(', ') : 'no page yet'}</summary>
          {pages.map((page) => <label className="check" key={page.id}><input type="checkbox" checked={item.pages.includes(page.id)} onChange={(event) => { const { checked } = event.target; edit(item.id, (now) => ({ pages: checked ? [...now.pages, page.id] : now.pages.filter((id) => id !== page.id) })) }} /> {page.label}</label>)}
        </details>
        <button type="button" className="builder-remove-location" onClick={() => setProjects((list) => list.filter((one) => one.id !== item.id))}>Remove job {index + 1}</button>
      </div>
    })}
    {projects.length < MAX_PROJECTS && <button type="button" className="btn ghost" onClick={() => setProjects((list) => [...list, { id: crypto.randomUUID(), title: '', before: '', after: '', beforeText: '', afterText: '', text: '', by: '', look: '', pages: pages[0] ? [pages[0].id] : [] }])}>Add a before and after job</button>}
  </fieldset>
}

// Reviews on the home page: picked from Google, or typed.
export function ReviewsPanel({ reviews, place, brand, demo, setReviews, setPlace }) {
  const [name, setName] = useState(brand)
  const [places, setPlaces] = useState(null)
  const [found, setFound] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const run = async (work) => { setBusy(true); setError(''); try { await work() } catch (failure) { setError(failure.message) } finally { setBusy(false) } }
  const search = () => run(async () => {
    setFound(null)
    setPlaces(demo ? [{ id: 'sample', ...samples.place, address: 'Sample data' }] : (await hqRequest(`/api/google-reviews?${new URLSearchParams({ name })}`)).places)
  })
  const open = (one) => run(async () => {
    const read = demo ? samples : await hqRequest(`/api/google-reviews?${new URLSearchParams({ place: one.id })}`)
    setFound(read.reviews)
    setPlaces(null)
    setPlace({ title: read.place.title || one.title, rating: read.place.rating || one.rating, count: read.place.count || one.count, at: day(), url: one.placeId ? `https://search.google.com/local/reviews?placeid=${one.placeId}` : '' })
  })
  const edit = (id, part) => setReviews((list) => list.map((item) => item.id === id ? { ...item, ...part } : item))
  const tick = (item, on) => setReviews((list) => on ? [...list, { ...item, of: place?.title || '' }] : list.filter((one) => one.id !== item.id))
  return <fieldset className="builder-service"><legend>Reviews on the home page</legend>
    <p className="muted">Only real reviews. A partner’s reviews are labeled with the partner’s name.</p>
    <div className="builder-block">
      <label>Business on Google<input value={name} maxLength={160} placeholder="Business name and city" onChange={(event) => setName(event.target.value)} /></label>
      <button type="button" className="btn ghost" disabled={busy || !name.trim()} onClick={search}>{busy ? 'Looking on Google…' : 'Find Google reviews'}</button>
      {!demo && <small className="muted">Uses 2 of your SerpApi searches.</small>}
      {error && <p className="err" role="alert">{error}</p>}
      {places && !places.length && <p className="muted">Google has no business with that name. Add the city and try again.</p>}
      {places?.map((one) => <button type="button" className="btn ghost builder-place" key={one.id} disabled={busy} onClick={() => open(one)}><b>{one.title}</b><small>{[one.address, one.count ? `${one.rating} from ${one.count} reviews` : 'No reviews yet'].filter(Boolean).join(', ')}</small></button>)}
      {found && !found.length && <p className="muted">This business has no written reviews on Google yet.</p>}
      {found?.length > 0 && <p className="muted">Tick the ones to show on the website.</p>}
      {found?.map((item) => { const on = reviews.some((one) => one.id === item.id); return <label className="check builder-review" key={item.id}><input type="checkbox" checked={on} disabled={!on && reviews.length >= MAX_REVIEWS} onChange={(event) => tick(item, event.target.checked)} /><span><b>{item.name}</b>, {item.stars} stars, {item.date}<br />{item.text}</span></label> })}
    </div>
    {place?.title && <p className="muted">{place.title}: {place.rating} from {place.count} Google reviews, checked {place.at}. This is a copy, so look again now and then. <button type="button" className="builder-jump" onClick={() => setPlace(null)}>Remove the rating</button></p>}
    <label>Link to all your Google reviews<input type="url" maxLength={500} value={place?.url || ''} placeholder="https://g.page/…" onChange={(event) => setPlace({ title: '', rating: 0, count: 0, at: '', ...place, url: event.target.value.trim() })} /></label>
    {reviews.map((item, index) => <div className="builder-block" key={item.id}>
      {item.link ? <p><b>{item.name}</b>, {item.stars} stars{item.of ? `, for ${item.of}` : ''}<br /><span className="muted">{item.text}</span></p> : <>
        <label>Review {index + 1}<textarea rows={3} maxLength={1500} value={item.text} onChange={(event) => edit(item.id, { text: event.target.value })} /></label>
        <label>Customer’s name<input maxLength={120} value={item.name} onChange={(event) => edit(item.id, { name: event.target.value })} /></label>
        <label>Stars<select value={item.stars || 0} onChange={(event) => edit(item.id, { stars: Number(event.target.value) })}><option value={0}>Don’t show stars</option>{[5, 4, 3, 2, 1].map((count) => <option key={count} value={count}>{count}</option>)}</select></label>
        <label>Who the work was done by, if not you<input maxLength={200} value={item.of || ''} onChange={(event) => edit(item.id, { of: event.target.value })} /></label>
      </>}
      <button type="button" className="builder-remove-location" onClick={() => setReviews((list) => list.filter((one) => one.id !== item.id))}>Remove this review</button>
    </div>)}
    {reviews.length < MAX_REVIEWS && <button type="button" className="btn ghost" onClick={() => setReviews((list) => [...list, { id: crypto.randomUUID(), name: '', text: '', stars: 0, date: '', link: '', of: '' }])}>Type a review</button>}
  </fieldset>
}
