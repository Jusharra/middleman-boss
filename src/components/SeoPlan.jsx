import { useEffect, useRef, useState } from 'react'
import { Check, Copy, ExternalLink, Plus, RefreshCw, X } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from './ui'
import { roomLabel } from '../lib/research'
import { scoreTone as tone } from '../lib/seoPlan'

const nice = (date) => new Date(date.length === 10 ? `${date}T12:00:00` : date).toLocaleDateString('en-US', { month: 'short', day: 'numeric' })
const when = (at) => new Date(at).toLocaleString('en-US', { month: 'short', day: 'numeric', hour: 'numeric', minute: '2-digit' })
const MONTH = 30 * 86_400_000
const place = (position) => position ? `#${position}` : 'not in top 30'

function Checks({ items }) {
  return <ul className="seochecks">{items.map((item) => <li key={item.label}>
    {item.ok ? <Check size={16} className="ok" aria-label="Fine" /> : <X size={16} className="bad" aria-label="Needs work" />}
    <span>{item.label}{!item.ok && item.fix && <small>{item.fix}</small>}</span></li>)}</ul>
}

// The website's report card: one percent for each thing on the build list.
function Grades({ items }) {
  return <ul className="seogrades">{items.map((item) => <li key={item.label}>
    <div className="rowline"><span>{item.label}</span><b className={tone(item.pct)}>{item.pct}%</b></div>
    <div className="meter" aria-hidden="true"><i className={tone(item.pct)} style={{ width: `${item.pct}%` }} /></div>
    {item.fix && <small>{item.fix}</small>}</li>)}</ul>
}

function SocialPages({ site, items }) {
  return <div className="card">
    <h3>Social pages for {site.name}</h3>
    <p className="muted">Make each page with the same name, phone and city as the website, then add its link to the site.</p>
    {items.map((item) => <div className="rowline" key={item.key}><span>{item.name}<small>{item.url ? 'Linked on your website' : 'Not linked on your website yet'}</small></span>
      {item.url ? <a className="link" href={item.url} target="_blank" rel="noreferrer">Open it <ExternalLink size={12} /></a> : <a className="btn ghost small" href={item.make} target="_blank" rel="noreferrer">Make the page <ExternalLink size={12} /></a>}</div>)}
    {items.some((item) => !item.url) && <Link className="btn ghost small" to={`/websites/${site.id}/edit?section=details`}>Add links in Quick Edit</Link>}
  </div>
}

function CopyButton({ text, label = 'Copy' }) {
  const [done, setDone] = useState(false)
  const copy = () => navigator.clipboard.writeText(text).then(() => { setDone(true); setTimeout(() => setDone(false), 1500) }, () => {})
  return <button type="button" className="btn ghost small" onClick={copy}><Copy size={13} /> {done ? 'Copied' : label}</button>
}

function Post({ item, onSave }) {
  const [open, setOpen] = useState(false)
  const [url, setUrl] = useState('')
  const [busy, setBusy] = useState(false)
  const [err, setErr] = useState('')
  const save = async (value) => {
    setBusy(true)
    setErr('')
    try { await onSave(item.place, value); setOpen(false); setUrl('') } catch (error) { setErr(`Not saved. ${error.message}.`) }
    setBusy(false)
  }
  return <li className="seopost">
    <div className="rowline"><span><b>{item.place}</b>: {item.kind}<small>{item.why}</small></span>
      {item.done ? <Badge tone="green">Posted {nice(item.done.date)}</Badge> : <button type="button" className="btn ghost small" aria-expanded={open} onClick={() => setOpen(!open)}>{item.place === 'Yelp' ? 'I listed it' : 'I posted it'}</button>}</div>
    {item.done ? <p className="muted"><a className="link" href={item.done.url} target="_blank" rel="noreferrer">See the post <ExternalLink size={12} /></a> <button type="button" className="textlink" disabled={busy} onClick={() => save(null)}>Take it off</button></p>
      : <p className="muted">{item.title && `Idea: “${item.title}”. `}{item.how}</p>}
    {open && !item.done && <form className="row" onSubmit={(event) => { event.preventDefault(); save(url) }}><input required type="url" aria-label={`Link to your ${item.place} post`} placeholder="Paste the link to your post" value={url} onChange={(event) => setUrl(event.target.value)} /><button className="btn small" disabled={busy}>{busy ? 'Saving…' : 'Save'}</button></form>}
    {err && <div className="err" role="alert">{err}</div>}
  </li>
}

// Everything to do for one keyword: on the page, around it, and on other websites.
export function KeywordPlan({ k, reading, onRead, onCompare, onPosted }) {
  const { plan } = k
  const [comparing, setComparing] = useState(false)
  const tried = useRef(false)
  const stale = Boolean(k.seen?.results) && (!plan?.rivals || Date.now() - Date.parse(plan.rivals.at) > MONTH)
  // Free: HQ opens the page one websites once a month, the first time this keyword is opened.
  useEffect(() => {
    if (!stale || tried.current) return
    tried.current = true
    setComparing(true)
    onCompare(k.id).catch(() => {}).finally(() => setComparing(false))
  }, [stale, k.id, onCompare])
  if (!plan) return null
  const { missing, brief } = plan
  const text = brief && [`Title: ${brief.title}`, `H1: ${brief.h1}`, ...brief.h2.map((line) => `H2: ${line}`), ...brief.questions.map((line) => `H3 (question): ${line}`), ...(missing.terms.length ? [`Words to work in where they are true: ${missing.terms.map((item) => item.text).join(', ')}`] : [])].join('\n')
  return <>
    <div className="rowline gaptop"><h4 className="sect">Your page for this search</h4>{onRead && <button type="button" className="btn ghost small" disabled={reading} onClick={onRead}><RefreshCw size={13} /> {reading ? 'Reading…' : 'Read it again'}</button>}</div>
    {!plan.read ? <p className="muted">{reading ? 'HQ is reading your website now.' : 'HQ has not read this website yet.'}</p> : plan.page ? <>
      <div className="rowline"><span>{plan.page.path}<small>{plan.page.title}</small></span><Badge tone={tone(plan.score)}>{plan.score} of 100</Badge></div>
      <Checks items={plan.checks} />
      <Link className="btn ghost small" to={`/websites/${k.siteId}/edit?${new URLSearchParams({ page: plan.page.path })}`}>Change this page in Quick Edit</Link>
    </> : <p>No page on your website is about this search yet.</p>}

    {plan.read && <>
      <h4 className="sect">What page one covers and you don't</h4>
      {plan.rivals?.pages.length ? <p className="muted">HQ read {plan.rivals.pages.length} {plan.rivals.pages.length === 1 ? 'business' : 'businesses'} on page one. They use about {plan.rivals.words.toLocaleString()} words{plan.page ? `, and your page has ${plan.page.words.toLocaleString()}` : ''}.</p>
        : comparing ? <p className="muted">Reading the businesses on page one…</p> : plan.rivals ? <p className="muted">The businesses on page one did not let HQ read their pages.</p> : !k.seen && <p className="muted">This fills in after the next weekly check.</p>}
      {!!missing.questions.length && <><b>Questions to answer</b><ul className="steps">{missing.questions.map((line) => <li key={line}>{line}</li>)}</ul></>}
      {!!missing.topics.length && <><b>Related searches no page of yours covers</b><div className="chips">{missing.topics.map((line) => <Badge key={line}>{line}</Badge>)}</div></>}
      {!!missing.terms.length && <><b>Words they use and you don't</b><div className="chips">{missing.terms.map((item) => <Badge key={item.text}>{item.text}</Badge>)}</div><p className="muted">Use only the ones that are true for your service.</p></>}
      {k.seen && !missing.questions.length && !missing.topics.length && !missing.terms.length && !comparing && <p className="muted">Nothing is missing that HQ can see.</p>}
      <details className="waiting"><summary>Titles and headings to start from</summary>
        <div className="seobrief"><p><b>Title</b> {brief.title}</p><p><b>H1</b> {brief.h1}</p>{brief.h2.map((line) => <p key={line}><b>H2</b> {line}</p>)}{brief.questions.map((line) => <p key={line}><b>H3</b> {line}</p>)}</div>
        <CopyButton text={text} label="Copy all" /></details>
    </>}

    <h4 className="sect">Show up on bigger websites</h4>
    <p className="muted">These can rank sooner than a new website. Write something new for each one.</p>
    <ul className="seoposts">{plan.posts.map((item) => <Post key={item.place} item={item} onSave={(name, url) => onPosted(k.id, name, url)} />)}</ul>
    {!!plan.lists.length && <p>{plan.lists.join(', ')} {plan.lists.length === 1 ? 'is' : 'are'} on page one too. If the business can have a listing there, get it listed.</p>}
  </>
}

// Changes next to the position before and after them.
export function Effects({ k }) {
  const list = k.plan?.effects || []
  if (!k.plan?.read && !list.length) return null
  return <>
    <h4 className="sect">What you changed, and what happened</h4>
    {list.length ? <><ul className="steps">{list.map((item) => <li key={`${item.date}${item.what}`}>{nice(item.date)}: {item.what}
      <small className="muted block">{item.after === undefined ? 'Waiting for the next weekly check.' : `${item.before === undefined ? 'Not checked before' : `Before: ${place(item.before)}`}. Now: ${place(item.after)}.`}</small></li>)}</ul>
    <p className="muted">Google can take weeks to react, and other things move rankings too.</p></>
      : <p className="muted">Nothing yet. HQ notices when this page changes, and when you save a post above, and shows the ranking before and after.</p>}
  </>
}

export function SitePlan({ site, info, reading, spare, onRead, onTrack }) {
  const [busy, setBusy] = useState('')
  const [err, setErr] = useState('')
  const { view, targets } = info
  const track = async (item) => {
    setBusy(item.keyword)
    setErr('')
    try { await onTrack(item) } catch (error) { setErr(`Not added. ${error.message}.`) }
    setBusy('')
  }
  return <div className="grid2 gaptop">
    <div className="card">
      <div className="rowline"><h3>{site.name}: SEO report card</h3>{onRead && <button type="button" className="btn ghost small" disabled={reading} onClick={onRead}><RefreshCw size={13} /> {reading ? 'Reading…' : 'Read it again'}</button>}</div>
      {info.problem && <div className="err" role="alert">{info.problem}.</div>}
      {view ? <><p className="muted">HQ read {view.pages} pages on {when(view.at)}. Press “Read it again” after you publish a change.</p><div className="sitescore"><b className={tone(view.score)}>{view.score}%</b><span>built the way your SEO build list asks</span></div>
        {!!view.next.length && <><h4 className="sect">Do this first</h4><ol className="steps">{view.next.map((item) => <li key={item.label}>{item.fix}</li>)}</ol></>}
        <h4 className="sect">Everything HQ graded</h4><Grades items={view.checks} />
        <p className="muted">HQ can't judge how the design looks, or whether the photos are your own. Check those by eye.</p>
        {!!view.changes.length && <><h4 className="sect">Changes HQ noticed</h4><ul className="steps">{view.changes.map((item) => <li key={`${item.date}${item.path}${item.what}`}>{nice(item.date)}, {item.path}: {item.what}</li>)}</ul></>}</>
        : <p className="muted">{reading ? 'HQ is reading your website now.' : info.problem ? '' : 'HQ has not read this website yet.'}</p>}
    </div>
    <div className="seoside">{view && <SocialPages site={site} items={view.social} />}<div className="card">
      <h3>Keywords to add next</h3>
      <p className="muted">From your Campaigns research, your own pages and what Google shows.{spare === null ? '' : spare ? ` Your search plan has room for about ${spare} more, for all websites together.` : ' Your search plan is full, so stop tracking one before you add another.'}</p>
      {targets.map((item) => <div className="rowline" key={`${item.keyword}${item.city}`}><span>{item.keyword}<small>{item.why}{item.room === null ? '' : `. ${roomLabel(item.room)[0]} on page one`}</small></span>
        <button type="button" className="btn ghost small" disabled={!!busy} aria-label={`Track ${item.keyword}`} onClick={() => track(item)}><Plus size={13} /> {busy === item.keyword ? 'Adding…' : 'Track'}</button></div>)}
      {!targets.length && <p className="muted">No ideas yet. Research this niche in <Link className="link" to="/campaigns">Campaigns</Link>.</p>}
      {err && <div className="err" role="alert">{err}</div>}
    </div></div>
  </div>
}
