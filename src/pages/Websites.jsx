import { useState } from 'react'
import { websites, territories } from '../data/mock'
import { Badge, PageHead, ViewToggle } from '../components/ui'

export default function Websites() {
  const [view, setView] = useState('cards')
  const tone = (s) => (s === 'Live' ? 'green' : 'gold')
  return (
    <>
      <PageHead title="Websites" sub={`${websites.length} sites`}>
        <ViewToggle value={view} onChange={setView} />
      </PageHead>
      {view === 'cards' ? (
        <div className="grid3">
          {websites.map((w) => (
            <div key={w.id} className="card site reveal">
              <div className="rowline"><h3>{w.name}</h3><Badge tone={tone(w.status)}>{w.status}</Badge></div>
              <p className="muted">{w.note}</p>
              <div className="kv">
                <span>Repo</span><b>{w.repo}</b>
                <span>Cities</span><b>{w.cities}</b>
                <span>Territories</span><b>{territories.filter((t) => t.site === w.name).length}</b>
              </div>
              <a className="link" href={`https://github.com/${w.repo}`} target="_blank" rel="noreferrer">Open repo →</a>
            </div>
          ))}
        </div>
      ) : (
        <div className="card tablecard reveal">
          <table>
            <thead><tr><th>Site</th><th>Status</th><th>Cities</th><th>Repo</th><th>Note</th></tr></thead>
            <tbody>{websites.map((w) => <tr key={w.id}><td>{w.name}</td><td><Badge tone={tone(w.status)}>{w.status}</Badge></td><td>{w.cities}</td><td>{w.repo}</td><td>{w.note}</td></tr>)}</tbody>
          </table>
        </div>
      )}
    </>
  )
}
