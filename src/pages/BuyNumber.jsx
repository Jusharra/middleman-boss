import { useState } from 'react'
import { availableNumbers } from '../data/mock'
import { Badge, PageHead } from '../components/ui'

export default function BuyNumber() {
  const [area, setArea] = useState('')
  const [bought, setBought] = useState([])
  const [msg, setMsg] = useState('')
  const results = availableNumbers.filter((n) => !area || n.area.startsWith(area))

  const buy = async (n) => {
    setMsg('')
    try {
      const res = await fetch('/.netlify/functions/callfire', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ action: 'lease', number: n.number }),
      })
      const j = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(j.error || 'CallFire is not connected yet')
      setBought([...bought, n.number])
    } catch (e) {
      setMsg(e.message + '. Nothing was purchased.')
    }
  }

  return (
    <>
      <PageHead title="Buy a Number" sub="Lease a CallFire tracking number for a new territory" />
      <div className="card reveal">
        <div className="filters">
          <input placeholder="Area code (e.g. 912)" value={area} onChange={(e) => setArea(e.target.value.replace(/\D/g, '').slice(0, 3))} />
        </div>
        {msg && <div className="err">{msg}</div>}
        {results.map((n) => (
          <div key={n.number} className="rowline">
            <div><b>{n.number}</b><small>{n.city}</small></div>
            {bought.includes(n.number) ? <Badge tone="green">Leased</Badge> : <button className="btn" onClick={() => buy(n)}>Lease number</button>}
          </div>
        ))}
        <p className="muted">These are sample numbers. Live search and leasing turn on once your CallFire login is added to the server settings.</p>
      </div>
    </>
  )
}
