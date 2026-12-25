import { useState } from 'react'
import { useData } from '../lib/data'
import { Badge, PageHead, ViewToggle } from '../components/ui'

const tone = { Active: 'green', Researching: 'gold', Dropped: 'red' }

export default function Campaigns() {
  const { niches, territories } = useData()
  const [view, setView] = useState('cards')
  return (
    <>
      <PageHead title="Campaigns" sub="One campaign per niche. Each city is a territory.">
        <ViewToggle value={view} onChange={setView} />
      </PageHead>
      {view === 'cards' ? (
        <div className="grid3">
          {niches.map((n) => {
            const t = territories.filter((x) => x.nicheId === n.id)
            return (
              <div key={n.id} className="card reveal">
                <div className="rowline"><h3>{n.name}</h3><Badge tone={tone[n.status]}>{n.status}</Badge></div>
                <p className="muted">{[n.industry, n.category, n.urgency && `${n.urgency} need`, n.season && `Peak: ${n.season}`].filter(Boolean).join(' · ')}</p>
                <div className="chips">{t.length ? t.map((x) => <span key={x.id} className="chip">{x.city}</span>) : <span className="muted">No territories yet</span>}</div>
              </div>
            )
          })}
        </div>
      ) : (
        <div className="card tablecard reveal">
          <table>
            <thead><tr><th>Niche</th><th>Industry</th><th>Trade</th><th>Urgency</th><th>Peak</th><th>Status</th><th>Territories</th></tr></thead>
            <tbody>{niches.map((n) => <tr key={n.id}><td>{n.name}</td><td>{n.industry || '—'}</td><td>{n.category || '—'}</td><td>{n.urgency || '—'}</td><td>{n.season || '—'}</td><td><Badge tone={tone[n.status]}>{n.status}</Badge></td><td>{territories.filter((x) => x.nicheId === n.id).length}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </>
  )
}
