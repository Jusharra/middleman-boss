import { useEffect, useMemo, useState } from 'react'
import { Check } from 'lucide-react'
import { addArticles, articleIdeas, articlesOf, MAX_ARTICLES } from '../lib/articles'
import { brandIdeas } from '../lib/brandNames'
import { removePage } from '../lib/cityPages'
import { hqRequest } from '../lib/draftSync'
import { checkPage, siteMap } from '../lib/seoCheck'
import { TITLE_MAX } from '../lib/siteGenerator'

const demo = import.meta.env.MODE === 'preview'

// Names that match what people search, and whether the .com is still free.
export function NameIdeas({ brief, onPick }) {
  const ideas = useMemo(() => brandIdeas(brief), [brief.city, brief.state, brief.keyword]) // eslint-disable-line react-hooks/exhaustive-deps
  const [found, setFound] = useState({})
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  useEffect(() => { setFound({}); setError('') }, [ideas])
  if (!ideas.length) return <p className="muted">Fill in the city and the keyword to see names that match the search.</p>
  const check = () => {
    setBusy(true)
    setError('')
    hqRequest(`/api/domain-check?domains=${ideas.map((item) => item.domain).join(',')}`).then((data) => setFound(data.domains), (failure) => setError(failure.message)).finally(() => setBusy(false))
  }
  return <section className="builder-names" aria-label="Brand name ideas">
    <h4>Names that match the search</h4>
    <ul>{ideas.map((item) => <li key={item.domain}>
      <button type="button" className="chip" onClick={() => onPick(item)}>{item.name}</button>
      <small className="muted">{item.domain} · {item.why}</small>
      {found[item.domain] && <small className={found[item.domain] === 'open' ? 'builder-success' : 'muted'}>{{ open: 'Looks free', taken: 'Taken', unknown: 'Could not check' }[found[item.domain]]}</small>}
    </li>)}</ul>
    <button type="button" className="btn ghost" disabled={busy || demo} onClick={check}>{busy ? 'Checking…' : 'Check which .com is free'}</button>
    {error && <p className="err" role="alert">{error}</p>}
    <p className="muted">HQ does not buy the domain. Make sure no local company already uses the name.</p>
  </section>
}

export function SeoPanel({ draft, setDraft, page, pages, go }) {
  const result = useMemo(() => checkPage(draft, page, pages), [draft, page, pages])
  const [map, setMap] = useState(null)
  useEffect(() => { setMap(null) }, [draft])
  const own = draft.pageContent?.[page.id] || {}
  const set = (key) => (event) => { const { value } = event.target; setDraft((old) => ({ ...old, pageContent: { ...old.pageContent, [page.id]: { ...old.pageContent?.[page.id], [key]: value } } })) }
  const open = result.checks.filter((item) => !item.ok)
  return <>
    <h4>{page.label}</h4>
    <p className="muted">Should be found for “{result.search}”. {open.length ? `${open.length} ${open.length === 1 ? 'thing' : 'things'} to improve.` : 'Everything here looks right.'} Pick another page at the top.</p>
    <ul className="builder-seo-checks">{[...open, ...result.checks.filter((item) => item.ok)].map((item) => <li key={item.label} className={item.ok ? 'ok' : ''}>
      {item.ok ? <><Check size={13} /> {item.label}</> : item.section === 'seo' ? item.fix : <button type="button" className="builder-jump" onClick={() => go(item.section)}>{item.fix}</button>}
    </li>)}</ul>
    <label>Google title<input value={own.title || ''} onChange={set('title')} placeholder={result.title} maxLength={120} /></label>
    <small className="muted">{result.title.length} letters. Up to about {TITLE_MAX} usually fit.</small>
    <label>Google description<textarea rows={3} value={own.description || ''} onChange={set('description')} placeholder={result.description} maxLength={200} /></label>
    <details className="builder-outline"><summary>Headings on this page</summary>
      <p><b>H1</b> {result.h1.join(' · ')}</p>
      {result.h2.map((text, index) => <p key={`2${index}`}><b>H2</b> {text}</p>)}
      {result.h3.map((text, index) => <p key={`3${index}`}><b>H3</b> {text}</p>)}
      <p className="muted">{result.words} words, {result.questions} questions, {result.links.length} links to other pages.</p>
    </details>
    <h4>The whole site</h4>
    {map ? <>
      <p className="muted">{map.live} pages are written and would go live. {map.alone.length ? `No page links to: ${map.alone.join(', ')}.` : 'Every one of them is linked from another page.'}</p>
      <ul className="builder-city-pages">{map.topics.map((topic) => <li key={topic.id}>
        <button type="button" onClick={() => go('seo', topic.id)}>{topic.title}</button>
        <span className="muted">{topic.written ? `${topic.guides} ${topic.guides === 1 ? 'guide' : 'guides'}, ${topic.questions} ${topic.questions === 1 ? 'answer' : 'answers'}, linked from ${topic.links}` : 'Not written'}</span>
      </li>)}</ul>
    </> : <button type="button" className="btn ghost" onClick={() => setMap(siteMap(draft))}>Check how the pages support each other</button>}
  </>
}

// Guides for the longer questions people ask before they hire someone.
export function ArticlesPanel({ draft, setDraft, go, current }) {
  const mine = articlesOf(draft)
  const ideas = useMemo(() => articleIdeas(draft), [draft.extraPages, draft.services, draft.searches, draft.keyword]) // eslint-disable-line react-hooks/exhaustive-deps
  const [title, setTitle] = useState('')
  const [service, setService] = useState('')
  const add = (list) => setDraft((old) => addArticles(old, list))
  const link = (id) => (event) => { const { value } = event.target; setDraft((old) => ({ ...old, extraPages: old.extraPages.map((item) => item.id === id ? { ...item, serviceId: value } : item) })) }
  const options = <><option value="">No service page</option>{draft.services.map((item) => <option key={item.id} value={item.id}>{item.title}</option>)}</>
  return <>
    <p className="muted">A guide answers one question people ask before they hire someone, then points to the service that fixes it. These come on top of your 30 pages.</p>
    {mine.length > 0 && <ul className="builder-guides">{mine.map((item) => <li key={item.id}>
      <button type="button" className="btn ghost" aria-pressed={item.id === current} onClick={() => go('pageContent', item.id)}>{item.title}</button>
      <label>Supports<select value={item.serviceId || ''} onChange={link(item.id)}>{options}</select></label>
      <button type="button" className="builder-remove-location" aria-label={`Remove ${item.title}`} onClick={() => { if (current === item.id) go('articles', 'home'); setDraft((old) => removePage(old, item.id)) }}>Remove</button>
    </li>)}</ul>}
    {mine.length < MAX_ARTICLES && <>
      {ideas.length > 0 && <><h4>Ideas</h4>
        {ideas.length > 1 && <button type="button" className="btn" onClick={() => add(ideas.slice(0, 6))}>Add the first {Math.min(6, ideas.length)}</button>}
        <ul className="builder-city-pages">{ideas.slice(0, 20).map((idea) => <li key={idea.title}><button type="button" onClick={() => add([idea])}>{idea.title}</button><span className="muted">{idea.from}</span></li>)}</ul></>}
      <form className="form" onSubmit={(event) => { event.preventDefault(); if (!title.trim()) return; add([{ title: title.trim(), serviceId: service }]); setTitle('') }}>
        <h4>Add your own</h4>
        <label>Question or title<input value={title} onChange={(event) => setTitle(event.target.value)} maxLength={120} required placeholder="How long does a water heater last?" /></label>
        <label>Service it supports<select value={service} onChange={(event) => setService(event.target.value)}>{options}</select></label>
        <button className="btn ghost">Add guide</button>
      </form>
    </>}
  </>
}
