import { useEffect, useMemo, useState } from 'react'
import { ArrowLeft, Check, ExternalLink, HelpCircle, X } from 'lucide-react'
import { Link, useNavigate, useParams } from 'react-router-dom'
import { Badge, Drawer, PageHead } from '../components/ui'
import { areaOf, loadCities, nearby } from '../lib/cities'
import { useData } from '../lib/data'
import { hqRequest } from '../lib/draftSync'
import { PLANS, nicheRules, readPageOne, roomLabel, ruleFor, scoreCity } from '../lib/research'

const blank = { keyword: '', looked: '', states: {}, ideas: [], checks: {} }
const TOP = 5
const near = (n) => n.toLocaleString()
const key = (city, keyword) => `${city.city}, ${city.state}|${keyword.toLowerCase()}`

// Made-up results, only for the shared demo.
function samplePage(keyword, { city, state }) {
  const seed = [...`${city}${keyword}`].reduce((sum, letter) => sum + letter.charCodeAt(0), 0)
  const title = (index) => (seed + index) % 4 === 0 ? `${keyword} in ${city}, ${state}` : `Sample business ${index + 1}`
  const sites = ['https://www.yelp.com/search', 'https://www.reddit.com/r/sample', 'https://www.angi.com/sample', 'https://www.youtube.com/watch']
  return readPageOne({
    organic_results: Array.from({ length: 9 }, (_, index) => (seed + index) % 3 === 0 ? { title: 'Sample listing', link: sites[(seed + index) % 4] } : { title: title(index), link: `https://sample${index}.example` }),
    local_results: { places: [{ reviews: seed % 200 }, { reviews: 40 }] }, related_questions: [{ question: `How much does ${keyword.toLowerCase()} cost?` }], related_searches: [{ query: `${keyword.toLowerCase()} near me` }, { query: `emergency ${keyword.toLowerCase()}` }],
  }, { keyword, city, state })
}

function Room({ room }) {
  const [label, tone] = roomLabel(room)
  return <Badge tone={tone}>{label}{room === null || room === undefined ? '' : ` · ${room}`}</Badge>
}

const marks = { yes: <Check size={15} className="ok" aria-label="Yes" />, no: <X size={15} className="bad" aria-label="No" />, unknown: <HelpCircle size={15} className="muted" aria-label="Not scored yet" /> }

function CityDetails({ row, niche, keyword, research, all, canCheck, busy, err, onCheck, onClose }) {
  const navigate = useNavigate()
  const towns = useMemo(() => nearby(all, row.home), [all, row.home])
  const [off, setOff] = useState([])
  const { home } = row
  const checks = Object.values(research.checks).filter((item) => item.city === home.city && item.state === home.state).sort((a, b) => b.room - a.room)
  const shown = research.checks[key(home, keyword)] || checks[0]
  const ideas = [...new Set([keyword, ...research.ideas, ...checks.flatMap((item) => item.related)].map((text) => text.toLowerCase().trim()))].filter((text) => !checks.some((item) => item.keyword.toLowerCase() === text))
  const picked = towns.filter((town) => !off.includes(town.city))
  const build = () => navigate(`/websites/new?${new URLSearchParams({ niche: niche.id, keyword: checks[0]?.keyword || keyword, city: home.city, state: home.state, towns: picked.map((town) => town.city).join('|') })}`)
  return <Drawer open onClose={onClose} title={`${home.city}, ${home.state}`}>
    {row.rule && <div className="err">{row.rule[1]}.</div>}
    <div className="kv"><span>Score</span><b>{row.score} of 100{row.final ? '' : ', page one not checked yet'}</b>
      {row.parts.map(([label, , value]) => [<span key={label}>{label}</span>, <b key={`${label}-v`}>{value === null ? 'Not known' : value}</b>])}
      <span>People in the city</span><b>{near(home.people)}</b><span>People in cities of 30,000 and up within 35 miles</span><b>{near(row.area.people)}</b></div>
    <h4 className="sect">Location pages</h4>
    <p className="muted">{home.city} plus {picked.length} {picked.length === 1 ? 'town' : 'towns'}. Click one to leave it out.</p>
    <div className="chips">{towns.map((town) => <button key={town.city} type="button" className={`chip${off.includes(town.city) ? '' : ' on'}`} aria-pressed={!off.includes(town.city)} onClick={() => setOff((old) => old.includes(town.city) ? old.filter((name) => name !== town.city) : [...old, town.city])}>{town.city} · {near(town.people)} · {town.miles} mi</button>)}</div>
    <div className="after"><button className="btn" onClick={build}>Build this site for {home.city}</button></div>
    <h4 className="sect">Keywords here</h4>
    {err && <div className="err" role="alert">{err}</div>}
    {checks.map((item) => <div className="rowline" key={item.keyword}><span>{item.keyword}<small>{item.exact} of the top 10 aim at this exact search</small></span><Room room={item.room} /></div>)}
    {ideas.slice(0, 12).map((text) => <div className="rowline" key={text}><span>{text}</span><button className="btn ghost" disabled={!canCheck || !!busy} onClick={() => onCheck([home], text)}>{busy ? 'Checking…' : 'Check'}</button></div>)}
    <p className="muted">Each check uses 1 search.</p>
    {shown && <>
      <h4 className="sect">Page one for “{shown.search || shown.keyword}”</h4>
      <p className="muted">{shown.businesses} business sites, {shown.directories} directories{shown.posts.length ? `, and posts on ${shown.posts.join(', ')}` : ''}. {shown.map ? `The map's businesses have about ${shown.reviews} reviews.` : 'No map.'}</p>
      <ol className="steps">{shown.results.map((item) => <li key={item.link}><a className="link" href={/^https?:/.test(item.link) ? item.link : undefined} target="_blank" rel="noreferrer">{item.title || item.site} <ExternalLink size={12} /></a><small className="muted"> {item.site}{item.exact ? ' · aims at this search' : item.kind === 'directory' ? ' · directory' : item.kind === 'post' ? ' · anyone can post here' : ''}</small></li>)}</ol>
      {shown.posts.length > 0 && <><h4 className="sect">Where you could post</h4><p>{shown.posts.join(', ')} already {shown.posts.length === 1 ? 'ranks' : 'rank'} here, so a post there can show up before your new site does.</p></>}
      {shown.questions.length > 0 && <><h4 className="sect">Questions people ask</h4><ul className="steps">{shown.questions.map((text) => <li key={text}>{text}</li>)}</ul><p className="muted">The builder gives these to the AI writer.</p></>}
    </>}
  </Drawer>
}

export default function CampaignResearch() {
  const { nicheId } = useParams()
  const { niches, live } = useData()
  const niche = niches.find((item) => item.id === nicheId)
  const [all, setAll] = useState(null)
  const [data, setData] = useState({ research: blank, connected: !live })
  const [typed, setTyped] = useState(null)
  const [plan, setPlan] = useState('several')
  const [state, setState] = useState('')
  const [find, setFind] = useState('')
  const [count, setCount] = useState(20)
  const [openAt, setOpenAt] = useState('')
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const { research } = data
  const keyword = (typed ?? (research.keyword || niche?.name || '')).trim()

  useEffect(() => { loadCities().then(setAll, () => setErr('HQ could not load the list of cities. Reload the page.')) }, [])
  useEffect(() => { if (live && nicheId) hqRequest(`/api/campaign-research?niche=${nicheId}&plan=1`).then(setData, (failure) => setErr(failure.message)) }, [live, nicheId])

  const rows = useMemo(() => {
    if (!all) return []
    const best = {}
    for (const item of Object.values(research.checks)) { const name = `${item.city}, ${item.state}`; if (item.room !== null && !(best[name] >= item.room)) best[name] = item.room }
    return Object.values(all).flat().filter((home) => home.people >= PLANS[plan].min && home.people <= PLANS[plan].max).map((home) => {
      const area = areaOf(all, home)
      const room = best[`${home.city}, ${home.state}`]
      return { home, area, room, rule: ruleFor(niche?.name, home.state), ...scoreCity({ home, area, plan, interest: Object.keys(research.states).length ? research.states[home.state] ?? 0 : null, room }) }
    }).sort((a, b) => Number(a.rule?.[0] === 'skip') - Number(b.rule?.[0] === 'skip') || Number(b.final) - Number(a.final) || b.score - a.score || b.home.people - a.home.people)
  }, [all, research, plan, niche])

  if (!niche) return <div className="card"><p>Niche not found.</p><Link className="link" to="/campaigns">Back to Campaigns</Link></div>

  const shown = rows.filter(({ home }) => (!state || home.state === state) && (!find || home.city.toLowerCase().includes(find.trim().toLowerCase())))
  const open = rows.find(({ home }) => `${home.city}, ${home.state}` === openAt)
  const canCheck = data.connected && !!keyword
  const next = shown.filter((row) => row.room === undefined && row.rule?.[0] !== 'skip').slice(0, TOP)
  const spent = (searches) => setData((old) => old.left === undefined ? old : { ...old, left: Math.max(0, old.left - searches) })

  async function look(event) {
    event.preventDefault()
    setErr('')
    setBusy('look')
    try {
      if (live) {
        const { research: saved } = await hqRequest('/api/campaign-research', { action: 'look', niche: nicheId, keyword })
        setData((old) => ({ ...old, research: saved }))
        spent(2)
      } else setData((old) => ({ ...old, research: { ...old.research, keyword, looked: 'sample', states: Object.fromEntries(Object.keys(all).map((code, index) => [code, 30 + (index * 37) % 70])), ideas: ['near me', 'cost', 'repair', 'company'].map((end) => `${keyword.toLowerCase()} ${end}`) } }))
      setTyped(null)
    } catch (failure) { setErr(failure.message) } finally { setBusy('') }
  }

  // One city after another. The first problem stops the rest, so searches are not wasted.
  async function check(homes, words = keyword) {
    setErr('')
    try {
      for (const [index, { city, state: code }] of homes.entries()) {
        setBusy(`Checking ${index + 1} of ${homes.length}…`)
        if (live) {
          const { research: saved } = await hqRequest('/api/campaign-research', { action: 'check', niche: nicheId, keyword: words, city, state: code })
          setData((old) => ({ ...old, research: saved }))
          spent(1)
        } else setData((old) => ({ ...old, research: { ...old.research, checks: { ...old.research.checks, [key({ city, state: code }, words)]: samplePage(words, { city, state: code }) } } }))
      }
    } catch (failure) { setErr(failure.message) } finally { setBusy('') }
  }

  return <>
    <Link className="website-back" to="/campaigns"><ArrowLeft size={16} /> Campaigns</Link>
    <PageHead title={niche.name} sub="Find the cities where this niche has room to rank, then build the site from there.">{!live && <Badge tone="gold">Sample data</Badge>}</PageHead>
    <div className="grid2">
      <div className="card"><h3>Does this niche fit your rules?</h3>
        {nicheRules(niche).map(([label, answer, why]) => <div className="rowline" key={label}><span>{label}<small>{answer === 'unknown' ? 'Not scored yet. Score it under Edit on Campaigns' : why}</small></span>{marks[answer]}</div>)}
      </div>
      <form className="card form" onSubmit={look}><h3>What customers search for</h3>
        <label>Main keyword<input required maxLength={80} value={typed ?? (research.keyword || niche.name)} onChange={(event) => setTyped(event.target.value)} /></label>
        <button className="btn" disabled={!canCheck || !all || !!busy}>{busy === 'look' ? 'Asking Google…' : research.looked && research.keyword === keyword ? 'Look again' : 'Get interest and keyword ideas'}</button>
        {live && !data.connected && <p className="muted">Connect SerpApi on the <Link className="link" to="/rankings">Rankings page</Link> to look things up. City sizes work without it.</p>}
        <p className="muted">Uses 2 searches.{data.left !== undefined ? ` ${data.left} of ${data.perMonth} left this month, shared with Rankings.` : ''}</p>
        {research.warning && <p className="muted">{research.warning}</p>}
        {research.ideas.length > 0 && <div className="chips" aria-label="Keyword ideas">{research.ideas.map((text) => <button type="button" key={text} className="chip" onClick={() => setTyped(text)}>{text}</button>)}</div>}
      </form>
    </div>
    {err && !open && <div className="err" role="alert">{err}</div>}
    <h2 className="gap">Cities for “{keyword}”</h2>
    <div className="filters">
      <select aria-label="Kind of campaign" value={plan} onChange={(event) => { setPlan(event.target.value); setCount(20) }}>{Object.entries(PLANS).map(([id, item]) => <option key={id} value={id}>{item.label}</option>)}</select>
      <select aria-label="State" value={state} onChange={(event) => setState(event.target.value)}><option value="">All states</option>{Object.keys(all || {}).map((code) => <option key={code}>{code}</option>)}</select>
      <input aria-label="Find a city" placeholder="Find a city" value={find} onChange={(event) => setFind(event.target.value)} />
      {next.length > 0 && <button className="btn" disabled={!canCheck || !!busy} onClick={() => check(next.map(({ home }) => home))}>{busy && busy !== 'look' ? busy : `Check page one for ${next.length === 1 ? 'this city' : `the top ${next.length}`} (${next.length} ${next.length === 1 ? 'search' : 'searches'})`}</button>}
    </div>
    <p className="muted">{PLANS[plan].help}. Cities you checked come first. Open one to see its towns, keywords and page one.</p>
    <div className="card tablecard"><table>
      <thead><tr><th>City</th><th>Score</th><th>Room on page one</th><th>People</th><th>Nearby market</th><th>State interest</th></tr></thead>
      <tbody>{shown.slice(0, count).map((row) => { const name = `${row.home.city}, ${row.home.state}`; return <tr key={name} className="click" onClick={() => { setErr(''); setOpenAt(name) }}>
        <td><button className="textlink">{name}</button>{row.rule && <small>{row.rule[1]}</small>}</td>
        <td><b>{row.score}</b>{!row.final && <small>Early score</small>}</td><td><Room room={row.room} /></td><td>{near(row.home.people)}</td>
        <td>{near(row.area.people)}<small>{row.area.over50} {row.area.over50 === 1 ? 'city' : 'cities'} of 50,000 and up</small></td>
        <td>{research.states[row.home.state] ?? '—'}</td></tr> })}</tbody>
    </table>{all && !shown.length && <p className="muted none">No city fits. Change the kind of campaign or the state.</p>}{!all && <p className="muted none">Loading cities…</p>}</div>
    {shown.length > count && <button className="btn ghost" onClick={() => setCount(count + 30)}>Show more cities</button>}
    <details className="waiting"><summary>How the score works</summary><p>Page one counts for half: fewer pages that already aim at the exact search means more room. City size counts for a quarter, interest in the state for 15%, and towns for location pages for 10%. State interest is Google Trends, where 100 is the state that searches for it the most. It is not a count of searches. HQ can't see how strong each site is (its DR), so look at the top results before you commit.</p><p className="muted">City populations: GeoNames, CC BY 4.0. Market: cities of 30,000 and up within 35 miles.</p></details>
    {open && all && <CityDetails key={openAt} row={open} niche={niche} keyword={keyword} research={research} all={all} canCheck={canCheck} busy={busy} err={err} onCheck={check} onClose={() => { setErr(''); setOpenAt('') }} />}
  </>
}
