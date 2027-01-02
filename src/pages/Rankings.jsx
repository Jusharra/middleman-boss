import { useCallback, useEffect, useRef, useState } from 'react'
import { ArrowDown, ArrowUp, Plus, RefreshCw } from 'lucide-react'
import { Badge, Drawer, Modal, PageHead } from '../components/ui'
import RankChart from '../components/RankChart'
import { Effects, KeywordPlan, SitePlan } from '../components/SeoPlan'
import { demoRankings } from '../data/rankings'
import { useData } from '../lib/data'
import { nextSteps, opportunity, roomLabel } from '../lib/research'
import { movesFor, scoreTone } from '../lib/seoPlan'
import { DEPTH, VIEWS, cityOf, isDue, keywordLines, mostSearches, moved, movedMonth, placeName, placeTone, roomFor, siteHealth } from '../lib/rankings'

const SIGN_UP = 'https://serpapi.com/users/sign_up'
const KEY_PAGE = 'https://serpapi.com/manage-api-key'
const READ_AGAIN = 12 * 3_600_000
// Steps from the website's own pages once HQ has read them, or from the ranking alone until then.
const stepsOf = (k) => { const own = movesFor(k); return own.length ? own : nextSteps(k) }
const today = () => new Intl.DateTimeFormat('en-CA').format(new Date())
const nice = (d) => new Date(`${d}T12:00:00`).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })

async function ask(body) {
  const res = await fetch('/api/rankings', body && { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) }).catch(() => null)
  if (!res) throw new Error('Could not reach the server')
  const out = await res.json().catch(() => ({}))
  if (res.status === 401) window.location.reload()
  if (!res.ok) throw Object.assign(new Error(out.error || 'Something went wrong'), { kind: out.kind })
  return out
}

function Move({ by }) {
  if (by === null) return <span className="muted">Too early</span>
  if (!by) return <span className="muted">No change</span>
  const Icon = by > 0 ? ArrowUp : ArrowDown
  return <span className={`move ${by > 0 ? 'up' : 'down'}`}><Icon size={14} aria-hidden="true" />{by > 0 ? 'Up' : 'Down'} {Math.abs(by)}</span>
}

function Connect({ onDone }) {
  const [key, setKey] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const save = async (e) => {
    e.preventDefault()
    setBusy(true)
    setErr('')
    try {
      await ask({ action: 'connect', key })
      await onDone()
    } catch (x) {
      setErr(`${x.message}.`)
      setBusy(false)
    }
  }
  return (
    <form className="card form narrow reveal" onSubmit={save}>
      <h3>Turn on rank checks</h3>
      <p className="muted">HQ looks up your keywords through SerpApi, a service that reads Google's results. Its free plan covers 250 searches a month.</p>
      <ol className="steps">
        <li><a className="link" href={SIGN_UP} target="_blank" rel="noreferrer">Make a free SerpApi account</a></li>
        <li><a className="link" href={KEY_PAGE} target="_blank" rel="noreferrer">Copy your private key</a> and paste it here</li>
      </ol>
      <label>SerpApi key<input required type="password" autoComplete="off" value={key} onChange={(e) => setKey(e.target.value)} /></label>
      {err && <div className="err" role="alert">{err}</div>}
      <button className="btn" disabled={busy}>{busy ? 'Connecting…' : 'Connect'}</button>
    </form>
  )
}

function AddKeywords({ websites, siteId, onClose, onAdd }) {
  const [form, setForm] = useState({ siteId: siteId || websites[0]?.id || '', city: '', keywords: '' })
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const set = (k) => (e) => setForm({ ...form, [k]: e.target.value })
  const save = async (e) => {
    e.preventDefault()
    if (!cityOf(form.city)) return setErr('Write the city with its state, like Fresno, CA.')
    setBusy(true)
    try {
      await onAdd(form)
      onClose()
    } catch (x) {
      setErr(`Not saved. ${x.message}.`)
      setBusy(false)
    }
  }
  return (
    <Modal open onClose={onClose} title="Add keywords">
      <form className="form" onSubmit={save}>
        <label>Website<select required value={form.siteId} onChange={set('siteId')}>{websites.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select></label>
        <label>City your customers search from<input required maxLength="100" placeholder="Fresno, CA" value={form.city} onChange={set('city')} /></label>
        <label>Keywords, one per line<textarea required rows="5" placeholder={'roadside assistance fresno\nflat tire repair fresno'} value={form.keywords} onChange={set('keywords')} /></label>
        {err && <div className="err" role="alert">{err}</div>}
        <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Add keywords'}</button>
      </form>
    </Modal>
  )
}

function Details({ k, busy, reading, canCheck, err, onCheck, onRemove, onClose, onRead, onCompare, onPosted }) {
  const [sure, setSure] = useState(false)
  const best = Math.min(...k.history.map((h) => h.position || Infinity))
  return (
    <Drawer open onClose={onClose} title={k.keyword}>
      <div className="kv">
        <span>Website</span><b>{k.site || 'None yet'}</b>
        <span>Searched from</span><b>{k.city || 'Not set'}</b>
        <span>Position now</span><b>{placeName(k)}</b>
        <span>Best so far</span><b>{Number.isFinite(best) ? `#${best}` : 'None yet'}</b>
        <span>Map pack</span><b>{k.map ? `#${k.map}` : 'Not in it'}</b>
        <span>Last 4 weeks</span><b>{k.checked ? <Move by={movedMonth(k)} /> : 'None yet'}</b>
        {k.page && <><span>Page Google shows</span><b><a className="link" href={k.page} target="_blank" rel="noreferrer">{k.page.replace(/^https?:\/\//, '')}</a></b></>}
      </div>
      {k.problem && <div className="err">{k.problem}.</div>}
      {!!stepsOf(k).length && <><h4 className="sect">Do this first</h4><ol className="steps">{stepsOf(k).slice(0, 4).map((text) => <li key={text}>{text}</li>)}</ol></>}
      {k.siteId && <KeywordPlan k={k} reading={reading} onRead={onRead} onCompare={onCompare} onPosted={onPosted} />}
      {k.history.length > 1 && <><h4 className="sect">Position over time</h4><RankChart history={k.history} /></>}
      <Effects k={k} />
      {k.seen && <>
        <h4 className="sect">Page one now</h4>
        <p className="muted">{k.seen.exact} of {k.seen.results.length} results aim at this exact search. <Badge tone={roomLabel(k.seen.room)[1]}>{roomLabel(k.seen.room)[0]}</Badge></p>
        <ol className="steps">{k.seen.results.map((item) => <li key={item.link}>{item.title || item.site}<small className="muted"> {item.site}</small></li>)}</ol>
      </>}
      {!!k.features.length && <><h4 className="sect">What else Google shows</h4><div className="chips">{k.features.map((f) => <Badge key={f}>{f}</Badge>)}</div></>}
      {!!k.history.length && (
        <>
          <h4 className="sect">Every check</h4>
          <table className="mini"><thead><tr><th>Date</th><th>Position</th><th>Map pack</th></tr></thead>
            <tbody>{[...k.history].reverse().map((h) => <tr key={h.date}><td>{nice(h.date)}</td><td>{h.position ? `#${h.position}` : `Not in top ${DEPTH}`}</td><td>{h.map ? `#${h.map}` : ''}</td></tr>)}</tbody></table>
        </>
      )}
      {err && <div className="err" role="alert">{err}</div>}
      <div className="row rankactions">
        {canCheck && k.siteId && <button className="btn" disabled={busy} onClick={onCheck}>{busy ? 'Working…' : 'Check now'}</button>}
        {sure
          ? <><button className="btn" disabled={busy} onClick={onRemove}>Yes, stop tracking</button><button className="btn ghost" onClick={() => setSure(false)}>Keep it</button></>
          : <button className="btn ghost" disabled={busy} onClick={() => setSure(true)}>Stop tracking</button>}
      </div>
      {sure && <p className="muted">This also deletes its past checks.</p>}
    </Drawer>
  )
}

export default function Rankings() {
  const { websites, live } = useData()
  const [data, setData] = useState(live ? null : demoRankings)
  const [err, setErr] = useState('')
  const [view, setView] = useState('all')
  const [site, setSite] = useState('')
  const [adding, setAdding] = useState(false)
  const [openId, setOpenId] = useState('')
  const [run, setRun] = useState(null)
  const [reading, setReading] = useState('')
  const readOnce = useRef(new Set())

  const load = useCallback(async () => {
    if (!live) return
    try {
      setData(await ask())
      setErr('')
    } catch (e) {
      setErr(`${e.message}.`)
    }
  }, [live])
  useEffect(() => { load() }, [load])

  const read = useCallback(async (siteId) => {
    readOnce.current.add(siteId)
    setReading(siteId)
    try {
      await ask({ action: 'readSite', siteId })
      await load()
    } catch (e) { setErr(`${e.message}.`) } finally { setReading('') }
  }, [load])
  // Reading your own websites is free, so HQ does it by itself when the last reading is old.
  useEffect(() => {
    if (!live || !data?.sites || reading) return
    const next = Object.entries(data.sites).find(([id, item]) => !readOnce.current.has(id) && (!item.at || Date.now() - Date.parse(item.at) > READ_AGAIN))
    if (next) read(next[0])
  }, [live, data, reading, read])
  const compare = useCallback(async (id) => { if (live) { await ask({ action: 'compare', id }); await load() } }, [live, load])

  if (!data) return <><PageHead title="Rankings" />{err ? <div className="card"><p>{err}</p><button className="btn" onClick={load}>Try again</button></div> : <p className="muted">Loading your keywords…</p>}</>

  const tracked = data.keywords.filter((k) => k.siteId)
  const waiting = data.keywords.filter((k) => !k.siteId)
  const due = tracked.filter((k) => isDue(k, today()))
  const canCheck = live && data.connected
  const inSite = tracked.filter((k) => !site || k.siteId === site)
  const shown = inSite.filter(VIEWS[view][1]).sort((a, b) => (a.position || 99) - (b.position || 99) || a.keyword.localeCompare(b.keyword))
  const sites = websites.filter((w) => tracked.some((k) => k.siteId === w.id))
  const open = data.keywords.find((k) => k.id === openId)

  // One keyword at a time. A problem with one keyword doesn't stop the rest; a problem with the account does.
  const check = async (list) => {
    setErr('')
    let failed = 0
    for (const [i, k] of list.entries()) {
      setRun({ at: i + 1, of: list.length })
      try {
        await ask({ action: 'check', id: k.id })
      } catch (e) {
        if (list.length === 1 || !['keyword', 'busy'].includes(e.kind)) {
          await load()
          setErr(`${e.message}.`)
          return setRun(null)
        }
        failed++
      }
    }
    await load()
    if (failed) setErr(`${failed} of ${list.length} keywords could not be checked. Open one to see why, or try again later.`)
    setRun(null)
  }

  const add = async (form) => {
    if (live) {
      await ask({ action: 'add', ...form })
      return load()
    }
    const name = websites.find((w) => w.id === form.siteId)?.name || ''
    const rows = keywordLines(form.keywords).map((keyword, i) => ({ id: `new${Date.now()}${i}`, keyword, siteId: form.siteId, site: name, city: cityOf(form.city).city, position: null, map: null, features: [], page: '', checked: '', problem: '', history: [] }))
    setData((d) => ({ ...d, keywords: [...d.keywords, ...rows] }))
  }

  const posted = async (id, place, url) => {
    if (live) { await ask({ action: 'posted', id, place, url }); return load() }
    setData((d) => ({ ...d, keywords: d.keywords.map((k) => k.id !== id ? k : { ...k, plan: { ...k.plan, posts: k.plan.posts.map((item) => item.place === place ? { ...item, done: url ? { url, date: today() } : null } : item) } }) }))
  }

  const removeOne = async (k) => {
    setErr('')
    setRun({ at: 1, of: 1 })
    try {
      if (live) await ask({ action: 'remove', id: k.id })
      setOpenId('')
      setData((d) => ({ ...d, keywords: d.keywords.filter((x) => x.id !== k.id) }))
    } catch (e) {
      setErr(`Not removed. ${e.message}.`)
    }
    setRun(null)
  }

  const count = (v) => inSite.filter(VIEWS[v][1]).length
  const wins = tracked.filter((k) => k.checked && !k.problem && stepsOf(k).length && (!site || k.siteId === site)).sort((a, b) => opportunity(b) - opportunity(a)).slice(0, 5)
  const page1 = tracked.filter((k) => k.position && k.position <= 10).length
  const most = mostSearches(tracked.length)
  const spare = roomFor(tracked.length, data.perMonth)

  return (
    <>
      <PageHead title="Rankings" sub="Where your websites show up in Google for the words your customers type">
        {canCheck && !!due.length && <button className="btn ghost rankbtn" disabled={!!run} onClick={() => check(due)}><RefreshCw size={16} />{run ? `Checking ${run.at} of ${run.of}…` : `Check ${due.length} now`}</button>}
        <button className="btn rankbtn" disabled={!websites.length} onClick={() => setAdding(true)}><Plus size={16} />Add keywords</button>
      </PageHead>
      {err && !open && <div className="err" role="alert">{err}</div>}
      {data.problem && <div className="err" role="alert">{data.problem}.</div>}
      {live && (!data.connected || data.problem) && <Connect key={String(data.connected)} onDone={load} />}

      <div className="grid4 rankkpis">
        {[['On page 1', page1, `of ${tracked.length} keywords`], ['Close to page 1', tracked.filter(VIEWS.close[1]).length, 'positions 11 to 20'], ['Moving up', tracked.filter(VIEWS.up[1]).length, 'since the check before'], ['Dropped', tracked.filter(VIEWS.down[1]).length, 'since the check before']].map(([label, n, note]) => (
          <div key={label} className="card kpi reveal"><small>{label}</small><b>{n}</b><span>{note}</span></div>
        ))}
      </div>

      {!!sites.length && (
        <>
          <h2>Your websites</h2>
          <div className="grid3">
            {sites.map((w) => {
              const h = siteHealth(tracked.filter((k) => k.siteId === w.id))
              return (
                <button key={w.id} className={`card click sitecard reveal ${site === w.id ? 'picked' : ''}`} aria-pressed={site === w.id} onClick={() => setSite(site === w.id ? '' : w.id)}>
                  <div className="rowline"><h3>{w.name}</h3><Badge tone={h.tone}>{h.label}</Badge></div>
                  {data.sites?.[w.id] && (data.sites[w.id].view ? <div className="sitescore"><b className={scoreTone(data.sites[w.id].view.score)}>{data.sites[w.id].view.score}%</b><span>SEO built</span></div>
                    : <p className="muted">{reading === w.id ? 'Grading it now…' : 'Not graded yet'}</p>)}
                  <p className="muted">{h.checked ? `${h.page1} of ${h.checked} keywords on page 1. ${h.up} up, ${h.down} down.` : `${h.total} ${h.total === 1 ? 'keyword' : 'keywords'} waiting for the first check.`}</p>
                  {h.why && <p className="muted">{h.why}</p>}
                </button>
              )
            })}
          </div>
        </>
      )}

      {!!sites.length && !site && <p className="muted">The percent is how well the site is built for SEO. The label is how its keywords do in Google. Click a website to see its report card.</p>}
      {site && data.sites?.[site] && <SitePlan key={site} site={websites.find((w) => w.id === site)} info={data.sites[site]} reading={reading === site} spare={spare} onRead={live ? () => read(site) : null} onTrack={(item) => add({ siteId: site, city: item.city, keywords: item.keyword })} />}

      {!!wins.length && <>
        <h2 className="gap">Best moves right now</h2>
        <div className="card reveal">{wins.map((k) => <div className="rowline" key={k.id}><span><button className="textlink" onClick={() => { setErr(''); setOpenId(k.id) }}>{k.keyword}</button><small>{k.site}. {stepsOf(k)[0]}</small></span><Badge tone={placeTone(k)}>{placeName(k)}</Badge></div>)}</div>
      </>}

      <h2 className="gap">{site ? websites.find((w) => w.id === site)?.name : 'All keywords'}</h2>
      <div className="chips rankviews">
        {Object.entries(VIEWS).map(([id, [label]]) => <button key={id} className={`chip ${view === id ? 'on' : ''}`} aria-pressed={view === id} onClick={() => setView(id)}>{label} ({count(id)})</button>)}
        {site && <button className="chip" onClick={() => setSite('')}>Show every website</button>}
      </div>
      <div className="card tablecard reveal">
        <table>
          <thead><tr><th>Keyword</th><th>Position</th><th>Page strength</th><th>Since last check</th><th>Map pack</th><th>Google also shows</th><th>Checked</th></tr></thead>
          <tbody>
            {shown.map((k) => (
              <tr key={k.id} className="click" onClick={() => { setErr(''); setOpenId(k.id) }}>
                <td><button className="textlink">{k.keyword}</button><small>{[k.site, k.city].filter(Boolean).join(', ')}</small></td>
                <td><Badge tone={k.problem ? 'red' : placeTone(k)}>{k.problem ? 'Needs a fix' : placeName(k)}</Badge></td>
                <td>{!k.plan?.read ? '' : k.plan.page ? <b>{k.plan.score}<small className="muted inline"> of 100</small></b> : <Badge tone="red">No page yet</Badge>}</td>
                <td>{k.history.length > 1 ? <Move by={moved(k)} /> : ''}</td>
                <td>{k.map ? `#${k.map}` : ''}</td>
                <td className="serp">{k.features.join(', ')}</td>
                <td>{k.checked ? nice(k.checked) : ''}</td>
              </tr>
            ))}
          </tbody>
        </table>
        {!shown.length && <p className="muted none">{tracked.length ? 'No keywords here right now.' : 'Add the words your customers type into Google.'}</p>}
      </div>

      {(!live || data.connected) && <p className="muted">HQ checks each keyword once a week and looks through the first {DEPTH} results. {data.perMonth ? `${data.left} of ${data.perMonth} searches left this month.` : ''} {data.perMonth && most > data.perMonth ? 'You track more keywords than your plan covers every week, so some will wait longer.' : ''}</p>}
      {!!waiting.length && <details className="waiting"><summary>{waiting.length} saved keywords have no website yet, so HQ doesn't check them</summary><ul>{waiting.map((k) => <li key={k.id}>{k.keyword}</li>)}</ul></details>}

      {adding && <AddKeywords websites={websites} siteId={site} onClose={() => setAdding(false)} onAdd={add} />}
      {open && <Details key={open.id} k={open} busy={!!run} reading={reading === open.siteId} onRead={live ? () => read(open.siteId) : null} onCompare={compare} onPosted={posted} canCheck={canCheck} err={err} onCheck={() => check([open])} onRemove={() => removeOne(open)} onClose={() => { setErr(''); setOpenId('') }} />}
    </>
  )
}
