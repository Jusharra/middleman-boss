import { useEffect } from 'react'
import { Link } from 'react-router-dom'
import { creditState } from '../lib/research'
import { useResearch } from '../lib/researchRunner'
import { Badge } from './ui'

const tones = { ok: 'green', low: 'gold', out: 'red', none: 'gray' }

// How many searches are left for research. Looks again when the page opens and when the person comes back to this tab.
export default function SearchCredits() {
  const { credits, refresh, queue } = useResearch()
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
    {queue.length > 0 && <div className="card queue" role="status" aria-label="Research line">
      <div className="rowline"><h3>Research line</h3><span className="muted">{queue.length === 1 ? '1 running' : `1 running · ${queue.length - 1} waiting`}</span></div>
      <ol>{queue.map(({ id, name, place, text }) => <li key={id} className="rowline"><span><Link className="textlink" to={`/campaigns/${id}`}>{name}</Link><small>{text}</small></span><Badge tone={place ? 'gray' : 'green'}>{place ? 'Waiting' : 'Running'}</Badge></li>)}</ol>
      <p className="muted">HQ researches one niche at a time.{queue.length > 1 ? ' Keep HQ open until the line is empty, or the ones waiting will not start.' : ' Keep HQ open until it finishes.'}</p>
    </div>}
  </>)
}
