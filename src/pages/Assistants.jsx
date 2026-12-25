import { assistants } from '../data/plans'
import { Badge, PageHead } from '../components/ui'

export default function Assistants() {
  return (
    <>
      <PageHead title="Assistants" sub="Virtual assistants and voice AI. A mix of both is planned." />
      <div className="grid3">
        {assistants.map((a) => (
          <div key={a.id} className="card reveal">
            <div className="rowline"><h3>{a.name}</h3><Badge tone={a.type === 'Voice AI' ? 'red' : 'gold'}>{a.type}</Badge></div>
            <p className="muted">{a.task}</p>
            <Badge>{a.status}</Badge>
          </div>
        ))}
      </div>
    </>
  )
}
