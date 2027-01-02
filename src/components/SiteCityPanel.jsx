import { useEffect, useRef, useState } from 'react'
import { Check } from 'lucide-react'
import { cityProblems, fieldLabel, thinCopy, unwritten, WRITE_BATCH, writeFields, writeRequest } from '../lib/siteEditor'

const blank = { name: '', state: '', phone: '', areas: '', notes: '' }

export default function SiteCityPanel({ site, cities, city, setCity, ask, openCity, onOpen, previewing, onPreview }) {
  const [form, setForm] = useState(blank)
  const [error, setError] = useState('')
  const [progress, setProgress] = useState('')
  const alive = useRef(true)
  useEffect(() => { alive.current = true; return () => { alive.current = false } }, [])
  const type = (key) => (event) => { const { value } = event.target; setForm((old) => ({ ...old, [key]: value })) }

  function add(event) {
    event.preventDefault()
    const name = form.name.trim()
    const state = form.state.trim().toUpperCase()
    if (!/[a-z]/i.test(name) || !/^[A-Z]{2}$/.test(state)) return setError('Enter a city and two-letter state.')
    if (cities.cities.some((item) => [name, `${name}, ${state}`].some((same) => item.name.toLowerCase() === same.toLowerCase()))) return setError(`${name} is already on this site.`)
    setError('')
    setForm(blank)
    setCity({ ...form, name, state, values: {}, facts: [], confirmed: [], approved: false })
  }

  // Any later change to the copy needs a fresh approval.
  const change = (part) => setCity((old) => old && { ...old, approved: false, ...part })

  async function write() {
    setError('')
    let working = city
    const todo = unwritten(cities, city)
    try {
      for (let done = 0; done < todo.length && alive.current; done += done ? WRITE_BATCH * 3 : WRITE_BATCH) {
        setProgress(`Writing ${done + 1} of ${todo.length}…`)
        // The first batch settles names and areas; after that, three run side by side.
        const batches = Array.from({ length: done ? 3 : 1 }, (_, index) => todo.slice(done + index * WRITE_BATCH, done + (index + 1) * WRITE_BATCH)).filter((batch) => batch.length)
        const settled = await Promise.allSettled(batches.map((batch) => ask(writeRequest(site, cities, working, batch))))
        const copies = settled.filter((item) => item.status === 'fulfilled').map((item) => item.value)
        const copy = { items: copies.flatMap((item) => item.items), facts: copies.flatMap((item) => item.facts) }
        const add = (old) => ({
          ...old, approved: false,
          // Keeps anything typed by hand while the writer was working.
          values: { ...Object.fromEntries(copy.items.map((item) => [item.id, item.text])), ...Object.fromEntries(Object.entries(old.values).filter(([, text]) => text.trim())) },
          facts: [...old.facts, ...[...new Set(copy.facts)].filter((text) => !old.facts.some((fact) => fact.text === text)).map((text) => ({ text, ok: false }))],
        })
        working = add(working)
        setCity((old) => old && old.name === working.name ? add(old) : old)
        const failed = settled.find((item) => item.status === 'rejected')
        if (failed) throw failed.reason
      }
    } catch (failure) { if (alive.current) setError(failure.message) }
    finally { if (alive.current) setProgress('') }
  }

  const todo = city ? unwritten(cities, city).length : 0
  const issues = city ? cityProblems(cities, city) : []
  const confirms = cities.fields.filter((field) => field.role === 'confirm')
  const hidden = city && confirms.some((field) => !city.confirmed.includes(field.id))

  return <>
    <ul className="builder-location-list">{cities.cities.map((item) => <li key={item.slug}>
      <button className="btn ghost" aria-pressed={openCity === item.slug} onClick={() => onOpen(item.slug)}>{item.name}</button>
    </li>)}</ul>
    {!city && <form className="form" onSubmit={add}>
      <h4>Add a city</h4>
      <div className="builder-pair">
        <label>City<input value={form.name} onChange={type('name')} maxLength={80} required /></label>
        <label>State<input value={form.state} onChange={type('state')} maxLength={2} required /></label>
      </div>
      {cities.model.phone && <label>Phone number for this city<input value={form.phone} onChange={type('phone')} type="tel" maxLength={24} /></label>}
      <label>Areas you serve there (optional)<input value={form.areas} onChange={type('areas')} maxLength={600} placeholder="Neighborhoods and nearby towns" /></label>
      <label>What you know about this city (optional)<textarea rows={2} value={form.notes} onChange={type('notes')} maxLength={2000} placeholder="Older homes, hard water, which highways you cover" /></label>
      <p className="muted">{cities.mode === 'pages' || !cities.cities.length ? 'The new city gets its own pages, in this site’s own design.' : `The new city gets the same pages as ${cities.model.name}, in this site’s own design.`}</p>
      {error && <p className="err" role="alert">{error}</p>}
      <button className="btn">Add city</button>
    </form>}
    {city && <section className="builder-service builder-city" aria-label={`${city.name} pages`}>
      <h4>{city.name}, {city.state}</h4>
      {cities.model.phone && <label>Phone number<input value={city.phone} type="tel" maxLength={24} onChange={(event) => change({ phone: event.target.value })} /></label>}
      <label>Areas you serve there<input value={city.areas} maxLength={600} onChange={(event) => change({ areas: event.target.value })} /></label>
      <label>What you know about this city<textarea rows={2} value={city.notes} maxLength={2000} onChange={(event) => change({ notes: event.target.value })} /></label>
      {todo > 0 && <button className="btn" disabled={!!progress} onClick={write}>{progress || `Write the local copy for ${city.name}`}</button>}
      {error && <p className="err" role="alert">{error}</p>}
      <button className="btn ghost" aria-pressed={previewing} onClick={onPreview}>Preview {city.name}</button>
      {thinCopy(cities) && <p className="muted">This site has only a little local copy per city, so its city pages read almost the same. Google can skip pages like that. Real local details in these boxes help.</p>}
      <details open={todo < writeFields(cities).length}><summary>Local copy ({writeFields(cities).length - todo} of {writeFields(cities).length} filled in)</summary>
        {writeFields(cities).map((field) => <label key={field.id}>{fieldLabel(field)}<textarea rows={Math.min(6, Math.ceil(String(field.value).length / 32) || 1)} value={city.values[field.id] || ''} placeholder={`${cities.model.name}: ${field.value}`} maxLength={2500}
          onChange={(event) => { const text = event.target.value; setCity((old) => ({ ...old, approved: false, values: { ...old.values, [field.id]: text } })) }} /></label>)}
      </details>
      {city.facts.length > 0 && <fieldset className="builder-facts"><legend>Check these facts</legend>
        <p className="muted">Tick what is true. If something is wrong, fix it above, then tick it.</p>
        {city.facts.map((fact, index) => <label className="check" key={`${index}-${fact.text}`}><input type="checkbox" checked={fact.ok} onChange={(event) => {
          const ok = event.target.checked
          setCity((old) => ({ ...old, approved: old.approved && ok, facts: old.facts.map((item, at) => at === index ? { ...item, ok } : item) }))
        }} /> {fact.text}</label>)}
      </fieldset>}
      {confirms.length > 0 && <fieldset className="builder-facts"><legend>Ready in {city.name}</legend>
        {confirms.map((field) => <label className="check" key={field.id}><input type="checkbox" checked={city.confirmed.includes(field.id)} onChange={(event) => change({
          confirmed: event.target.checked ? [...city.confirmed, field.id] : city.confirmed.filter((id) => id !== field.id),
        })} /> {fieldLabel(field)}</label>)}
        {hidden && <p className="muted">This site can keep a city hidden until all of these are ticked.</p>}
      </fieldset>}
      {city.approved
        ? <p className="builder-success"><Check size={14} />Approved. Publish it from Changes.</p>
        : <>{issues.length > 0 && <p className="muted">Before you can approve: {issues.join(', ')}.</p>}
          <button className="btn" disabled={issues.length > 0 || !!progress} onClick={() => setCity((old) => ({ ...old, approved: true }))}>Approve {city.name}</button></>}
      <button className="btn ghost" disabled={!!progress} onClick={() => setCity(null)}>Discard {city.name}</button>
    </section>}
  </>
}
