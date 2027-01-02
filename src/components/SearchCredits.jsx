import { useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { useData } from '../lib/data'
import { creditState } from '../lib/research'
import { useResearch } from '../lib/researchRunner'
import { Badge } from './ui'

const tones = { ok: 'green', low: 'gold', out: 'red', none: 'gray' }

// How many searches are left for research. Looks again when the page opens and when the person comes back to this tab.
export default function SearchCredits() {
  const { credits, refresh } = useResearch()
  useEffect(() => {
    const look = () => document.visibilityState === 'visible' && refresh()
    look()
    document.addEventListener('visibilitychange', look)
    return () => document.removeEventListener('visibilitychange', look)
  }, [refresh])
  const { connected, left, perMonth, problem } = credits
  const { level, label, text } = creditState(credits)
  const known = connected && left !== undefined && !problem
  return (<>
    <div className={`card searches ${level}`} role="status" aria-label="Search credits">
      <div className="rowline">
        <span><b>{known ? `${left.toLocaleString()}${perMonth ? ` of ${perMonth.toLocaleString()}` : ''} searches left this month` : 'Search credits'}</b><small>{text}</small></span>
        <Badge tone={tones[level]}>{label}</Badge>
      </div>
      {known && perMonth > 0 && <div className="meter" aria-hidden="true"><i style={{ width: `${Math.min(100, (left / perMonth) * 100)}%` }} /></div>}
      {connected === false ? <Link className="link" to="/rankings">Connect SerpApi</Link> : level !== 'ok' && level !== 'none' && <a className="link" href="https://serpapi.com/manage-api-key" target="_blank" rel="noreferrer">Open my SerpApi account</a>}
    </div>
    <ResearchLine />
  </>)
}

// What is being researched, what waits, and what stopped, with a way out when something is stuck.
const SLOW = 20_000
function ResearchLine() {
  const { niches } = useData()
  const { queue, jobs, mark, start, stop } = useResearch()
  const step = queue[0] && `${queue[0].id}|${queue[0].text}`
  const [slow, setSlow] = useState('')
  useEffect(() => {
    if (!step) return
    const timer = setTimeout(() => setSlow(step), SLOW)
    return () => clearTimeout(timer)
  }, [step])
  const halted = Object.entries(jobs).flatMap(([id, job]) => {
    const niche = niches.find((n) => n.id === id)
    return niche && ['stopped', 'running'].includes(job.state) && !queue.some((item) => item.id === id) ? [{ niche, job }] : []
  })
  if (!queue.length && !halted.length) return null
  const waiting = queue.length - 1
  return (
    <div className="card queue" role="region" aria-label="Research line">
      <div className="rowline"><h3>Research line</h3><span className="muted">{[queue.length && '1 running', waiting > 0 && `${waiting} waiting`, halted.length && `${halted.length} not finished`].filter(Boolean).join(' · ')}</span></div>
      <ol>
        {queue.map(({ id, name, place, text }) => (
          <li key={id} className="rowline">
            <span><Link className="textlink" to={`/campaigns/${id}`}>{name}</Link><small>{text}</small>{!place && slow === step && <small className="goldtxt" role="status">Taking longer than usual. HQ gives up on a step after 45 seconds and moves on.</small>}</span>
            <span className="row"><Badge tone={place ? 'gray' : slow === step ? 'gold' : 'green'}>{place ? 'Waiting' : slow === step ? 'Slow' : 'Running'}</Badge>
              <button type="button" className="btn ghost" aria-label={`${place ? 'Remove' : waiting > 0 ? 'Skip' : 'Stop'} ${name}`} onClick={() => stop(id)}>{place ? 'Remove' : waiting > 0 ? 'Skip' : 'Stop'}</button></span>
          </li>
        ))}
        {halted.map(({ niche, job }) => {
          const stopped = job.state === 'stopped'
          return (
            <li key={niche.id} className="rowline">
              <span><Link className="textlink" to={`/campaigns/${niche.id}`}>{niche.name}</Link><small>{stopped ? `${job.problem || 'Something went wrong'}. Cities already checked are saved.` : 'Open in another tab, or interrupted. HQ picks it up after 3 quiet minutes.'}</small></span>
              <span className="row"><Badge tone={stopped ? 'red' : 'gold'}>{stopped ? 'Stopped' : 'Interrupted'}</Badge>
                <button type="button" className="btn" aria-label={`Try ${niche.name} again`} onClick={() => start(niche, '', false, job.goal)}>{stopped ? 'Try again' : 'Continue now'}</button>
                <button type="button" className="btn ghost" aria-label={`Clear ${niche.name}`} onClick={() => mark(niche.id, 'seen').catch(() => {})}>Clear</button></span>
            </li>
          )
        })}
      </ol>
      {queue.length > 0 && <p className="muted">HQ researches one niche at a time.{waiting > 0 ? ' Keep HQ open until the line is empty, or the ones waiting will not start.' : ' Keep HQ open until it finishes.'}</p>}
    </div>
  )
}
