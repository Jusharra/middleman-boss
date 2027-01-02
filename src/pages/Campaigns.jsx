import { useEffect, useRef, useState } from 'react'
import { Link } from 'react-router-dom'
import { useData } from '../lib/data'
import { CRITERIA, MAX_NICHES, NICHE_STATUSES, SORTS, URGENCIES, lineup, nichesFromCsv, risky, scoreOf, scored, searchWords, sortNiches, statusOf } from '../lib/niches'
import { hqRequest } from '../lib/draftSync'
import { bestOf, RESEARCH_CITIES, RESEARCH_SEARCHES, roomLabel } from '../lib/research'
import { useResearch } from '../lib/researchRunner'
import { industriesOf } from '../lib/services'
import { SITE_GOAL } from '../lib/stages'
import SearchCredits from '../components/SearchCredits'
import { NewService } from '../components/Services'
import { Badge, Modal, PageHead, Tabs, ViewToggle, csvText, money, parseCsv } from '../components/ui'

const tone = { Active: 'green', Researching: 'gold', Dropped: 'red' }
const blank = { name: '', industry: '', category: '', status: 'Researching', urgency: '', ticket: '', typical: '', season: '', siteId: '', note: '', scores: {} }

function Score({ n }) {
  const score = scoreOf(n)
  if (score === null) return <span className="muted">{scored(n) ? `${scored(n)} of ${CRITERIA.length} scored` : 'Not scored'}</span>
  return <><b>{score.toFixed(1)}</b> <span className="muted">of 5</span></>
}

function Rate({ label, help, value, onChange }) {
  return (
    <div className="rate">
      <div><b>{label}</b><small>{help}</small></div>
      <div className="toggle" role="group" aria-label={`${label}, 1 to 5`}>
        {[1, 2, 3, 4, 5].map((v) => <button key={v} type="button" aria-label={`${label} ${v}`} aria-pressed={value === v} className={value === v ? 'on' : ''} onClick={() => onChange(value === v ? 0 : v)}>{v}</button>)}
      </div>
    </div>
  )
}

export default function Campaigns() {
  const { niches, territories, websites, partners, live, change } = useData()
  const [view, setView] = useState('cards')
  const [tab, setTab] = useState('all')
  const [industry, setIndustry] = useState('')
  const [sort, setSort] = useState('score')
  const [form, setForm] = useState(null)
  const [doomed, setDoomed] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const [best, setBest] = useState({})
  const [checked, setChecked] = useState({})
  const [added, setAdded] = useState('')
  const [ready, setReady] = useState(false)
  const [batch, setBatch] = useState(null)
  const [sheet, setSheet] = useState(null)
  const [notice, setNotice] = useState('')
  const file = useRef(null)
  const { credits, queue, now, jobs, fresh, read, start } = useResearch()
  // Keywords looked up before are not paid for again, so the cities are the least it can cost. The research itself checks the exact number.
  const short = (searches) => credits.connected === false ? 'Connect SerpApi first' : credits.left < searches ? `Needs ${searches} searches, and you have ${credits.left} left` : ''
  // A new niche is researched by itself. Waits until Airtable has given the niche its id.
  useEffect(() => {
    const made = added && niches.find((n) => n.name.trim().toLowerCase() === added.toLowerCase())
    if (!made || (live && made.id.startsWith('new-'))) return
    setAdded('')
    start(made)
  }, [added, niches, live, start])
  useEffect(() => { if (live) hqRequest('/api/campaign-research').then((data) => { setBest(data.best); setChecked(data.checked || {}); setReady(true) }, () => {}) }, [live, jobs])
  const citiesFound = (n) => live ? best[n.id] || [] : fresh[n.id] ? bestOf(fresh[n.id]).slice(0, 3) : []
  const howMany = (n) => live ? checked[n.id] || 0 : fresh[n.id] ? bestOf(fresh[n.id]).length : 0
  // A draft is still being considered and has used no searches yet.
  const isDraft = (n) => (!live || ready) && statusOf(n) === 'Researching' && !howMany(n) && !now[n.id]
  const unchecked = !live || ready ? sortNiches(niches.filter((n) => statusOf(n) !== 'Dropped' && !howMany(n) && !now[n.id] && !n.id.startsWith('new-')), 'score') : []
  // Shows what it costs first. Nothing is ticked, so searches are only spent on the niches picked here.
  const openBatch = () => {
    setErr('')
    setBatch({ ids: [] })
    read(unchecked[0].id).then((saved) => setBatch((old) => old && { ...old, left: saved.left, problem: saved.connected ? '' : 'Connect SerpApi on the Rankings page first.' }), (failure) => setBatch((old) => old && { ...old, problem: failure.message }))
  }

  const plan = lineup(niches, websites, SITE_GOAL)
  const inIndustry = niches.filter((n) => !industry || n.industry === industry)
  const shown = sortNiches(inIndustry.filter((n) => tab === 'all' || (tab === 'draft' ? isDraft(n) : statusOf(n) === tab)), sort)
  const count = (s) => inIndustry.filter((n) => statusOf(n) === s).length
  const tabs = [['all', `All ${inIndustry.length}`], ['draft', `Drafts ${inIndustry.filter(isDraft).length}`], ...Object.entries(NICHE_STATUSES).map(([s, label]) => [s, `${label} ${count(s)}`])]
  const citiesOf = (n) => territories.filter((t) => t.nicheId === n.id)
  const siteOf = (n) => websites.find((w) => w.id === n.siteId)
  const usedBy = (n) => citiesOf(n).length + partners.filter((p) => p.serviceIds.includes(n.id)).length

  const open = (show, what) => { setErr(''); show(what) }
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })
  const edit = (n) => open(setForm, { ...n, status: statusOf(n), ticket: n.ticket || '', typical: n.typical || '', search: searchWords(n.name), named: n.name })

  const run = async (failed, job) => {
    setBusy(true)
    setErr('')
    try {
      await job()
      setForm(null)
      setDoomed(null)
    } catch (e) {
      setErr(`${failed} ${e.message}.`)
    } finally {
      setBusy(false)
    }
  }

  const save = (e) => {
    e.preventDefault()
    const { id, search, named, ...rest } = form
    const then = e.nativeEvent.submitter?.value
    const row = { ...rest, id: id || `new-${Date.now()}`, name: form.name.trim(), industry: form.industry.trim(), category: form.category.trim(), ticket: Number(form.ticket) || 0 }
    const same = (n) => n.id !== id && n.name.trim().toLowerCase() === row.name.toLowerCase()
    if (niches.some(same)) return setErr('That niche is already on the list.')
    run('Not saved.', async () => {
      await change(
        (d) => ({ niches: id ? d.niches.map((n) => (n.id === id ? row : n)) : [...d.niches, row] }),
        { action: 'saveNiche', ...row, id },
      )
      if (!id && row.status !== 'Dropped' && then !== 'draft') setAdded(row.name)
      if (id && then === 'research') start(row, search.trim() && search !== searchWords(named) ? search.trim() : searchWords(row.name))
    })
  }

  const choose = async (e) => {
    const chosen = e.target.files[0]
    e.target.value = ''
    if (!chosen) return
    setErr('')
    setNotice('')
    if (!/\.csv$/i.test(chosen.name)) return setErr('Save the file as CSV first. In Excel or Google Sheets, choose Save as or Download, then CSV.')
    const read = nichesFromCsv(parseCsv(await csvText(chosen)), niches)
    if (!read.rows.length) return setErr(read.skipped.length ? 'Every niche in that file is already on your list.' : 'HQ found no niches in that file. It needs a column named Niche.')
    setSheet({ ...read, file: chosen.name })
  }
  const bringIn = () => run('Not all were imported.', async () => {
    const { rows } = sheet
    await change((d) => ({ niches: [...d.niches, ...rows.map((row, i) => ({ ...blank, ...row, id: `new-${Date.now()}-${i}` }))] }), { action: 'importNiches', rows })
    setSheet(null)
    setTab('draft')
    setNotice(`${rows.length} ${rows.length === 1 ? 'niche is' : 'niches are'} in Drafts. No searches were used.`)
  })

  const move = (n, status) => run('Not moved.', () => change((d) => ({ niches: d.niches.map((x) => (x.id === n.id ? { ...x, status } : x)) }), { action: 'moveNiche', id: n.id, status }))
  const remove = () => run('Not deleted.', () => change((d) => ({ niches: d.niches.filter((n) => n.id !== doomed.id) }), { action: 'deleteNiche', id: doomed.id }))

  const Move = ({ n }) => (
    <select aria-label={`Where ${n.name} stands`} disabled={busy} value={statusOf(n)} onChange={(e) => move(n, e.target.value)}>
      {Object.entries(NICHE_STATUSES).map(([s, label]) => <option key={s} value={s}>{label}</option>)}
    </select>
  )
  const Buttons = ({ n }) => (
    <>
      <button className="btn ghost" aria-label={`Edit ${n.name}`} onClick={() => edit(n)}>Edit</button>
      <button className="btn ghost" aria-label={`Delete ${n.name}`} onClick={() => open(setDoomed, n)}>Delete</button>
    </>
  )

  return (
    <>
      <PageHead title="Campaigns" sub="Collect niches, compare them, and pick the ones that become your websites.">
        <ViewToggle value={view} onChange={setView} options={['cards', 'compare']} />
        <button className="btn ghost" onClick={() => file.current.click()}>Import</button>
        <input ref={file} type="file" accept=".csv" hidden aria-label="Import niches from a CSV file" onChange={choose} />
        <button className="btn" onClick={() => open(setForm, { ...blank, industry })}>Add niche</button>
      </PageHead>

      <SearchCredits />

      <div className="card reveal lineup">
        <div className="rowline">
          <h3>My {SITE_GOAL} websites</h3>
          <span className="muted">{[`${plan.sites} on the Websites page`, plan.waiting && `${plan.waiting} picked, no website yet`, plan.over ? `${plan.over} too many` : `${plan.open} open`].filter(Boolean).join(' · ')}</span>
        </div>
        <div className="slots">
          {plan.slots.map((s, i) => (
            <div key={s.id} className={`slot ${s.site ? 'built' : 'next'}`}>
              <small>{i + 1}</small><b>{s.name}</b>
              <span>{s.site ? s.niches.map((n) => n.name).join(', ') || 'No niche linked' : 'Needs a website'}</span>
            </div>
          ))}
          {Array.from({ length: plan.open }, (_, i) => <div key={i} className="slot"><small>{plan.slots.length + i + 1}</small><span>Open</span></div>)}
        </div>
      </div>

      <Tabs options={tabs} value={tab} onChange={setTab} />
      <div className="filters">
        <select aria-label="Industry" value={industry} onChange={(e) => setIndustry(e.target.value)}><option value="">All industries</option>{industriesOf(niches).map((i) => <option key={i}>{i}</option>)}</select>
        <select aria-label="Sort by" value={sort} onChange={(e) => setSort(e.target.value)}>{Object.entries(SORTS).map(([k, [label]]) => <option key={k} value={k}>Sort: {label}</option>)}</select>
        {unchecked.length > 0 && <button className="btn ghost" onClick={openBatch}>Research {unchecked.length} {unchecked.length === 1 ? 'niche' : 'niches'} not checked yet</button>}
      </div>
      {err && !form && !doomed && !sheet && <div className="err" role="alert">{err}</div>}
      {notice && <p className="builder-success" role="status">{notice}</p>}
      {!shown.length && <div className="card"><p className="muted">Nothing here yet.</p></div>}

      {!!shown.length && (view === 'cards' ? (
        <div className="grid3">
          {shown.map((n) => {
            const cities = citiesOf(n)
            const facts = [
              ['Score', <Score key="s" n={n} />],
              ['Website', siteOf(n)?.name || 'None yet'],
              n.urgency && ['They need it', URGENCIES[n.urgency] || n.urgency],
              n.typical ? ['Typical ticket', n.typical] : n.ticket > 0 && ['Usual job price', money(n.ticket)],
              n.season && ['Busy season', n.season],
            ].filter(Boolean)
            return (
              <div key={n.id} className="card site">
                <div className="rowline"><h3>{n.name}</h3><Badge tone={isDraft(n) ? 'gray' : tone[statusOf(n)]}>{isDraft(n) ? 'Draft' : NICHE_STATUSES[statusOf(n)]}</Badge></div>
                <p className="muted">{[n.industry, n.category].filter(Boolean).join(' › ')}</p>
                <div className="kv">{facts.map(([k, v]) => [<span key={k}>{k}</span>, <b key={`${k}-v`}>{v}</b>])}</div>
                {risky(n) && <p><Badge tone="red">Check the rules first</Badge></p>}
                {n.note && <p className="muted">{n.note}</p>}
                {!!cities.length && <div className="chips">{cities.map((t) => <span key={t.id} className="chip">{t.place || t.city}</span>)}</div>}
                {howMany(n) > 0 && <p className="muted">Best of {howMany(n)} {howMany(n) === 1 ? 'city' : 'cities'} checked, by room on page one</p>}
                {citiesFound(n).map((item) => <div className="rowline" key={`${item.city}, ${item.state}`}><span>{item.city}, {item.state}<small>{item.keyword}</small></span><Badge tone={roomLabel(item.room)[1]}>{roomLabel(item.room)[0]} · {item.room}</Badge></div>)}
                {queue.filter(({ id }) => id === n.id).map(({ place, text }) => <p key="line" className="muted">{place ? `Waiting to be researched: ${text.toLowerCase()}` : `Researching: ${text}`}</p>)}
                <div className="row after"><Link className="btn ghost" to={`/campaigns/${n.id}`}>Cities and keywords</Link>
                  {(!live || ready) && !now[n.id] && (howMany(n) ? <button className="btn ghost" disabled={!!short(RESEARCH_CITIES)} title={short(RESEARCH_CITIES) || `Uses ${RESEARCH_CITIES} searches`} aria-label={`New cities for ${n.name}`} onClick={() => start(n, '', true)}>New cities</button>
                    : <button className="btn" disabled={!!short(RESEARCH_CITIES)} title={short(RESEARCH_CITIES) || `Uses ${RESEARCH_SEARCHES} searches`} aria-label={`Research ${n.name}`} onClick={() => start(n)}>Research</button>)}</div>
                <div className="after">{siteOf(n) ? <Link className="btn ghost" to={`/websites/${n.siteId}/edit`}>Edit its website</Link> : <Link className="btn" to={`/websites/new?niche=${n.id}`}>Build this site</Link>}</div>
                <div className="row after"><Move n={n} /><Buttons n={n} /></div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="card tablecard">
          <table>
            <thead><tr><th>Niche</th><th>Score</th>{CRITERIA.map(([k, , label]) => <th key={k}>{label}</th>)}<th>Typical ticket</th><th>They need it</th><th>Website</th><th>Status</th><th /></tr></thead>
            <tbody>
              {shown.map((n) => (
                <tr key={n.id}>
                  <td><button className="textlink" onClick={() => edit(n)}>{n.name}</button><div className="muted">{[n.industry, n.category].filter(Boolean).join(' › ')}</div></td>
                  <td><Score n={n} /></td>
                  {CRITERIA.map(([k]) => <td key={k}>{n.scores[k] || '—'}</td>)}
                  <td>{n.typical || (n.ticket ? money(n.ticket) : '—')}</td>
                  <td>{URGENCIES[n.urgency] || n.urgency || '—'}</td>
                  <td>{siteOf(n)?.name || <Link className="textlink" to={`/websites/new?niche=${n.id}`}>Build this site</Link>}</td>
                  <td><Move n={n} /></td>
                  <td><div className="row"><Link className="btn ghost" to={`/campaigns/${n.id}`}>Cities</Link><Buttons n={n} /></div></td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      ))}

      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? 'Edit niche' : 'Add niche'} wide>
        {form && (
          <form className="form" onSubmit={save}>
            <div className="pair">
              <NewService value={{ industry: form.industry, trade: form.category, name: form.name }} onChange={(v) => setForm({ ...form, industry: v.industry, category: v.trade, name: v.name })} />
              <label>Where it stands
                <select value={form.status} onChange={set('status')}>{Object.entries(NICHE_STATUSES).map(([s, label]) => <option key={s} value={s}>{label}</option>)}</select>
              </label>
            </div>
            <label>Note (optional)
              <textarea rows={2} maxLength={5000} value={form.note} onChange={set('note')} placeholder="Where you came across it, or why it looks good" />
            </label>
            <div className="pair">
              <label>How soon customers need it
                <select value={form.urgency} onChange={set('urgency')}><option value="">Not sure</option>{Object.entries(URGENCIES).map(([u, label]) => <option key={u} value={u}>{label}</option>)}</select>
              </label>
              <label>Usual job price
                <input type="number" min="0" step="1" value={form.ticket} onChange={set('ticket')} placeholder="$" />
              </label>
              <label>Typical ticket
                <input maxLength={60} value={form.typical} onChange={set('typical')} placeholder="$1,500 – $6,000" />
              </label>
              <label>Busy season
                <input maxLength={100} value={form.season} onChange={set('season')} placeholder="Year round" />
              </label>
              <label>Its website
                <select value={form.siteId} onChange={set('siteId')}><option value="">None yet</option>{websites.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
              </label>
            </div>
            {form.id && isDraft(form) && <label>Words to look up when you research it
              <input maxLength={80} value={form.search} onChange={set('search')} />
              <small className="muted">What a customer would type into Google, without the city.</small>
            </label>}
            <fieldset className="labels">
              <div><b>Score it (optional)</b><p className="muted">5 is best. Calls, need and SBA loan count double. A 1 or 2 on rules holds the total down to 2.</p></div>
              {CRITERIA.map(([k, , label, help]) => <Rate key={k} label={label} help={help} value={form.scores[k]} onChange={(v) => setForm({ ...form, scores: { ...form.scores, [k]: v } })} />)}
            </fieldset>
            <p className="muted">{live ? 'Saves to Airtable.' : 'Sample data, so nothing is saved.'}{!form.id && form.status !== 'Dropped' && ` HQ then looks up keywords and cities for it by itself, with up to ${RESEARCH_SEARCHES} searches, and the bell tells you when it is done. Save it as a draft to use none.`}{form.id && isDraft(form) && ` This is a draft. Research uses up to ${RESEARCH_SEARCHES} searches.`}</p>
            {err && <div className="err" role="alert">{err}</div>}
            <div className="row">
              <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save niche'}</button>
              {!form.id && <button className="btn ghost" value="draft" disabled={busy}>Save as draft</button>}
              {form.id && isDraft(form) && <button className="btn ghost" value="research" disabled={busy}>Save and research</button>}
            </div>
          </form>
        )}
      </Modal>

      <Modal open={!!sheet} onClose={() => setSheet(null)} title="Import niches as drafts" wide>
        {sheet && (
          <div className="form">
            <p>{sheet.rows.length} new {sheet.rows.length === 1 ? 'niche' : 'niches'} in {sheet.file}. They go to Drafts, and no searches are used until you research one.</p>
            {sheet.skipped.length > 0 && <p className="muted">Already on your list, so left out: {sheet.skipped.join(', ')}.</p>}
            <div className="tablecard importlist"><table>
              <thead><tr><th>Niche</th><th>Industry</th><th>Trade</th><th>Typical ticket</th><th>Note</th></tr></thead>
              <tbody>{sheet.rows.map((row) => <tr key={row.name}><td><b>{row.name}</b></td><td>{row.industry || '—'}</td><td>{row.category || '—'}</td><td>{row.typical || '—'}</td><td>{row.note || '—'}</td></tr>)}</tbody>
            </table></div>
            {sheet.rows.length > MAX_NICHES && <div className="err" role="alert">Import up to {MAX_NICHES} at a time. Split the file first.</div>}
            {err && <div className="err" role="alert">{err}</div>}
            <button className="btn" disabled={busy || sheet.rows.length > MAX_NICHES} onClick={bringIn}>{busy ? 'Importing…' : `Import ${sheet.rows.length} as drafts`}</button>
          </div>
        )}
      </Modal>

      <Modal open={!!batch} onClose={() => setBatch(null)} title="Research your niches">
        {batch && (
          <form className="form" onSubmit={(e) => { e.preventDefault(); unchecked.filter((n) => batch.ids.includes(n.id)).forEach((n) => start(n)); setBatch(null) }}>
            <p>HQ looks up keywords and the {RESEARCH_CITIES} best cities for each niche you tick. That is up to {RESEARCH_SEARCHES} searches a niche.</p>
            {unchecked.map((n) => <label className="check" key={n.id}><input type="checkbox" checked={batch.ids.includes(n.id)} onChange={(e) => { const on = e.target.checked; setBatch((old) => ({ ...old, ids: on ? [...old.ids, n.id] : old.ids.filter((id) => id !== n.id) })) }} /> {n.name}</label>)}
            <p className="muted">Up to {batch.ids.length * RESEARCH_SEARCHES} searches.{batch.left !== undefined ? ` ${batch.left} left this month, shared with Rankings.` : ''} Keep HQ open until the bell says they are done.</p>
            {batch.problem && <div className="err" role="alert">{batch.problem}</div>}
            {batch.left !== undefined && batch.ids.length * RESEARCH_SEARCHES > batch.left && <div className="err" role="alert">That is more than you have left. Untick some.</div>}
            <button className="btn" disabled={!batch.ids.length || !!batch.problem || (batch.left !== undefined && batch.ids.length * RESEARCH_SEARCHES > batch.left)}>Research {batch.ids.length} {batch.ids.length === 1 ? 'niche' : 'niches'}</button>
          </form>
        )}
      </Modal>

      <Modal open={!!doomed} onClose={() => setDoomed(null)} title={`Delete ${doomed?.name}?`}>
        {doomed && (usedBy(doomed) ? (
          <div className="form">
            <p>Businesses or cities in HQ still use this niche, so it can't be deleted. Mark it as Passed to set it aside.</p>
            {err && <div className="err" role="alert">{err}</div>}
            <button className="btn" disabled={busy} onClick={() => move(doomed, 'Dropped')}>Mark as Passed</button>
            <button className="btn ghost" onClick={() => setDoomed(null)}>Leave it</button>
          </div>
        ) : (
          <div className="form">
            <p>This takes it off your list in HQ and Airtable, with its scores and note.{siteOf(doomed) ? ' Its website stays on the ' : ''}{siteOf(doomed) && <Link className="textlink" to="/websites">Websites page</Link>}{siteOf(doomed) ? '.' : ''}</p>
            {err && <div className="err" role="alert">{err}</div>}
            <button className="btn" disabled={busy} onClick={remove}>{busy ? 'Deleting…' : 'Delete niche'}</button>
            <button className="btn ghost" onClick={() => setDoomed(null)}>Keep it</button>
          </div>
        ))}
      </Modal>
    </>
  )
}
