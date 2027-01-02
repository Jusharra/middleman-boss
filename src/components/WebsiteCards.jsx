import { ArrowDown, ArrowUp, Globe, Phone, Trophy } from 'lucide-react'
import { Link } from 'react-router-dom'
import { Badge } from './ui'
import { moved } from '../lib/rankings'
import { durationLabel, siteDomain } from '../lib/websitePerformance'

const tones = { Live: 'green', Building: 'gold', Draft: 'gold', Paused: 'gray' }
export const WebsiteStatus = ({ status }) => <Badge tone={tones[status]}>{status}</Badge>

export function WebsiteThumbnail({ site, large = false }) {
  const repo = site.repo?.split('/').at(-1)?.toLowerCase()
  const theme = { applianceheros: 'appliance', 'curbside-auto': 'roadside', portapotty: 'portable', 'concierge-connect': 'luxury' }[repo]
  if (!theme) return <div className={`website-thumb empty ${large ? 'large' : ''}`}><Globe size={24} /><span>No preview image</span></div>
  return (
    <div className={`website-thumb ${theme} ${large ? 'large' : ''}`} aria-hidden="true">
      <div className="website-thumb-header"><b>{site.name}</b><span>Services &nbsp; Locations</span></div>
      <div className="website-thumb-hero">
        <strong>{{ appliance: 'Hot water when you need it', roadside: 'Help when you’re stuck', portable: 'Portable restrooms for every job', luxury: 'A more personal concierge' }[theme]}</strong>
        <i>Explore services</i>
      </div>
      <div className="website-thumb-tiles"><i /><i /><i /></div>
    </div>
  )
}

export function RankChange({ keyword }) {
  const change = moved(keyword)
  if (!change) return <span className="muted" aria-label="No recorded movement">—</span>
  const Arrow = change > 0 ? ArrowUp : ArrowDown
  return <span className={`website-rank-change ${change > 0 ? 'up' : 'down'}`} aria-label={`${Math.abs(change)} places ${change > 0 ? 'up' : 'down'}`}><Arrow size={12} />{Math.abs(change)}</span>
}

export function WebsiteDetails({ site }) {
  return (
    <dl className="website-details">
      <div><dt>Repo</dt><dd>{site.repo ? <a href={`https://github.com/${site.repo}`} target="_blank" rel="noreferrer">{site.repo}</a> : 'Not added'}</dd></div>
      <div><dt>Cities</dt><dd>{site.cities}</dd></div>
      <div><dt>Territories</dt><dd>{site.territories}</dd></div>
      <div><dt>One of the 10</dt><dd>{site.counts ? 'Yes' : 'No'}</dd></div>
    </dl>
  )
}

export function WebsiteCard({ site, keyword, rankStatus, months, hasCalls, callStatus, inTransfer, onEdit, onPreview, onClone }) {
  const path = `/websites/${site.id}`
  return (
    <article className="card website-card" aria-label={site.name}>
      <button className="website-thumbnail-button" aria-label={`Preview ${site.name}`} onClick={onPreview}><WebsiteThumbnail site={site} /></button>
      <div className="website-identity">
        <div className="website-title"><h3><Link to={path}>{site.name}</Link></h3><WebsiteStatus status={site.status} />{inTransfer && <Badge tone="gold">In transfer</Badge>}</div>
        {site.url ? <a className="website-domain" href={site.url} target="_blank" rel="noreferrer">{siteDomain(site)}</a> : <span className="muted">Domain not added</span>}
        <div className="website-actions">
          <Link to={path}>Dashboard</Link><Link to={`${path}/edit`}>Edit website</Link><button onClick={onEdit}>Quick Edit</button><button onClick={onPreview}>Preview</button><button onClick={onClone}>Clone</button>
        </div>
        {site.note && <p className="website-note muted">{site.note}</p>}
        <WebsiteDetails site={site} />
      </div>
      <section className="website-rank-block">
        <h4><Trophy size={15} /> Keyword Ranking</h4>
        {keyword ? <><span>{keyword.keyword}</span><div className="website-rank-value"><strong>{keyword.position ? `#${keyword.position}` : '—'}</strong><RankChange keyword={keyword} /></div><small className="muted">{keyword.city || 'City not set'}</small></> :
          <p className="muted">{{ loading: 'Loading rankings…', disconnected: 'Rank tracking is disconnected.', error: 'Rankings unavailable.' }[rankStatus] || 'No keywords tracked yet.'}</p>}
        <Link className="website-small-link" to={`${path}#keywords`}>View details</Link>
      </section>
      <section className="website-call-block">
        <h4><Phone size={15} /> Call Overview</h4>
        {callStatus && <p className="muted">{callStatus}</p>}
        {!callStatus && (hasCalls ? months.map((month, index) => (
          <div className="website-month" key={month.label}>
            <span>{index ? 'Last month' : 'This month'}</span>
            <div><strong>{month.count}</strong><small>Calls</small></div>
            <div><strong>{durationLabel(month.seconds)}</strong><small>Duration</small></div>
          </div>
        )) : <p className="muted">No tracking number linked.</p>)}
      </section>
    </article>
  )
}
