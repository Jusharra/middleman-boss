import { useState } from 'react'
import { availableNumbers } from '../data/mock'
import { useData } from '../lib/data'
import { PageHead } from '../components/ui'

export default function BuyNumber() {
  const { live } = useData()
  const [near, setNear] = useState('')
  const [results, setResults] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)

  const search = async (e) => {
    e.preventDefault()
    setErr('')
    if (!live) return setResults(availableNumbers.filter((n) => !near || n.area === near))
    setBusy(true)
    try {
      const res = await fetch(`/api/callfire?near=${near}`)
      const body = await res.json().catch(() => ({}))
      if (!res.ok) throw new Error(body.error || 'Could not reach the server')
      setResults(body.numbers)
    } catch (e) {
      setResults(null)
      setErr(`${e.message}.`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHead title="Buy a Number" sub="Find a CallFire tracking number for a new territory" />
      <div className="card reveal">
        <form className="filters" onSubmit={search}>
          <input aria-label="Area code or ZIP" inputMode="numeric" placeholder="Area code or ZIP" value={near} onChange={(e) => setNear(e.target.value.replace(/\D/g, '').slice(0, 5))} />
          <button className="btn" disabled={busy}>{busy ? 'Searching…' : 'Search'}</button>
        </form>
        {err && <div className="err">{err}</div>}
        {results && !results.length && <p className="muted">No numbers there right now. Try a nearby area code or ZIP.</p>}
        {results?.map((n) => <div key={n.number} className="rowline"><div><b>{n.number}</b><small>{n.city}</small></div></div>)}
        <p className="muted">{live ? 'Search only. Nothing can be bought from this page yet.' : 'These are sample numbers.'}</p>
      </div>
    </>
  )
}
