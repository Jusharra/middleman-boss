import { useEffect } from 'react'
import { Link } from 'react-router-dom'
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
  return (
    <div className={`card searches ${level}`} role="status" aria-label="Search credits">
      <div className="rowline">
        <span><b>{known ? `${left.toLocaleString()}${perMonth ? ` of ${perMonth.toLocaleString()}` : ''} searches left this month` : 'Search credits'}</b><small>{text}</small></span>
        <Badge tone={tones[level]}>{label}</Badge>
      </div>
      {known && perMonth > 0 && <div className="meter" aria-hidden="true"><i style={{ width: `${Math.min(100, (left / perMonth) * 100)}%` }} /></div>}
      {connected === false ? <Link className="link" to="/rankings">Connect SerpApi</Link> : level !== 'ok' && level !== 'none' && <a className="link" href="https://serpapi.com/manage-api-key" target="_blank" rel="noreferrer">Open my SerpApi account</a>}
    </div>
  )
}
