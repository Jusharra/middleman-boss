import { useCallback, useEffect, useState } from 'react'
import { Link } from 'react-router-dom'
import { RefreshCw } from 'lucide-react'
import { availableNumbers } from '../data/mock'
import { change as phoneChange, read } from '../lib/callfire'
import { useData } from '../lib/data'
import { digits as last10 } from '../lib/phone'
import { Modal, PageHead } from '../components/ui'

const EMPTY = { type: 'local', area: '', zip: '', city: '', state: '', digits: '', match: 'contains' }
const where = (n) => (n.tollFree ? 'Toll-free' : [n.city, n.state].filter(Boolean).join(', '))

export default function BuyNumber() {
  const { live, websites, change, loadPhone } = useData()
  const [form, setForm] = useState(EMPTY)
  const [asked, setAsked] = useState(null)
  const [found, setFound] = useState(null)
  const [wallet, setWallet] = useState(null)
  const [pick, setPick] = useState(null)
  const [siteId, setSiteId] = useState('')
  const [done, setDone] = useState(null)
  const [err, setErr] = useState('')
  const [buyErr, setBuyErr] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (k, clean = (v) => v) => (e) => setForm({ ...form, [k]: clean(e.target.value) })
  const only = (max) => (v) => v.replace(/\D/g, '').slice(0, max)
  const toll = form.type === 'tollfree'

  const loadWallet = useCallback(() => { read('?wallet=1').then(setWallet).catch(() => {}) }, [])
  useEffect(() => { if (live) loadWallet() }, [live, loadWallet])

  const search = async (filters) => {
    setErr('')
    setBusy(true)
    setAsked(filters)
    try {
      if (live) {
        const { type, ...rest } = filters
        const used = Object.entries(rest).filter(([k, v]) => v && !(type === 'tollfree' && ['zip', 'city', 'state'].includes(k)))
        setFound(await read(`?${new URLSearchParams([['find', type], ...used])}`))
      } else {
        const numbers = availableNumbers.filter((n) => !filters.area || n.number.includes(`(${filters.area})`))
        setFound({ numbers, looked: numbers.length })
      }
    } catch (e) {
      setFound(null)
      setErr(`${e.message}.`)
    } finally {
      setBusy(false)
    }
  }

  const buy = async () => {
    setBusy(true)
    setBuyErr('')
    try {
      const result = await phoneChange('buyNumber', { number: pick.number, confirmed: true })
      let linked = true
      if (siteId) linked = await change(() => ({}), { action: 'assignNumber', number: pick.number, siteId, partnerId: '', status: 'Available' }).then(() => true, () => false)
      setDone({ ...result, linked })
      setFound((f) => ({ ...f, numbers: f.numbers.filter((n) => n.number !== pick.number) }))
      setPick(null)
      loadPhone()
      loadWallet()
    } catch (e) {
      setBuyErr(`${e.message}.`)
    } finally {
      setBusy(false)
    }
  }

  const price = pick && wallet?.[pick.tollFree ? 'tollfree' : 'local']
  const open = (n) => { setBuyErr(''); setSiteId(''); setPick(n) }

  return (
    <>
      <PageHead title="Buy a Number" sub="Search and buy a tracking number for a new territory">
        {wallet?.credits != null && <span className="credit"><small>CallFire credit left</small><b>{wallet.credits.toLocaleString()}</b></span>}
      </PageHead>

      {done && (
        <div className="okay bought" role="status">
          <span>{done.bought ? `${done.number} is yours.` : `CallFire is still working on ${done.number}. It shows up in Active Numbers when it's ready, so don't buy it again.`}{!done.linked && " It isn't linked to the website yet, so set that on its page."}</span>
          <Link className="btn" to={done.bought ? `/numbers/${last10(done.number)}?tab=Voice+Settings` : '/numbers'}>{done.bought ? 'Set up forwarding' : 'Active Numbers'}</Link>
        </div>
      )}

      <form className="card form buyform reveal" onSubmit={(e) => { e.preventDefault(); setDone(null); search(form) }}>
        <div className="fields">
          <label>Number type
            <select value={form.type} onChange={set('type')}><option value="local">Local, United States (+1)</option><option value="tollfree">Toll-free (+1)</option></select>
          </label>
          <label>{toll ? 'Toll-free prefix (optional)' : 'Area code'}
            <input inputMode="numeric" placeholder={toll ? 'e.g. 855, 877' : 'e.g. 559, 912, 701'} value={form.area} onChange={set('area', only(3))} />
          </label>
          {!toll && <>
            <label>City<input placeholder="e.g. Fresno" maxLength="40" value={form.city} onChange={set('city')} /></label>
            <div className="pair">
              <label>State<input placeholder="e.g. CA" value={form.state} onChange={set('state', (v) => v.replace(/[^a-z]/gi, '').slice(0, 2).toUpperCase())} /></label>
              <label>ZIP<input inputMode="numeric" placeholder="e.g. 93721" value={form.zip} onChange={set('zip', only(5))} /></label>
            </div>
          </>}
          <label>Match type
            <select value={form.match} onChange={set('match')}><option value="contains">Number contains</option><option value="starts">Starts with (after the area code)</option><option value="ends">Ends with</option></select>
          </label>
          <label>Phone number digits (optional)
            <input inputMode="numeric" placeholder="e.g. 123, 555, 2020" value={form.digits} onChange={set('digits', only(7))} />
          </label>
        </div>
        <div className="row">
          <button className="btn" disabled={busy}>{busy && !pick ? 'Searching…' : 'Search numbers'}</button>
          <button type="button" className="btn ghost" onClick={() => { setForm(EMPTY); setFound(null); setErr('') }}>Reset filters</button>
        </div>
        {err && <div className="err">{err}</div>}
      </form>

      {found && (
        <section className="results-list">
          <div className="rowline">
            <h3>Search results ({found.numbers.length})</h3>
            <button className="btn ghost add" disabled={busy} onClick={() => search(asked)}><RefreshCw size={15} /> Refresh</button>
          </div>
          {asked.digits && found.looked > 0 && <p className="muted">Matched against the {found.looked} numbers CallFire offered for this search.</p>}
          {!found.numbers.length ? <div className="card muted">{found.looked ? 'None of the numbers here have those digits. Try fewer digits or another area code.' : 'No numbers there right now. Try a nearby area code, city or ZIP.'}</div> : (
            <div className="card tablecard">
              <table className="numbers">
                <thead><tr><th>Number</th><th>Type</th><th>State</th><th>City</th><th>ZIP</th><th aria-label="Buy" /></tr></thead>
                <tbody>
                  {found.numbers.map((n) => (
                    <tr key={n.number} className="click" onClick={() => open(n)}>
                      <td><span className="bignum">{n.number}</span></td>
                      <td>{n.tollFree ? 'Toll-free' : 'Local'}</td>
                      <td>{n.state || '—'}</td>
                      <td>{n.city || '—'}</td>
                      <td>{n.zip || '—'}</td>
                      <td><button className="btn" aria-label={`Buy ${n.number}`} onClick={(e) => { e.stopPropagation(); open(n) }}>Buy</button></td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </section>
      )}

      <Modal open={!!pick} onClose={() => !busy && setPick(null)} title={`Buy ${pick?.number}?`}>
        {pick && (
          <div className="form">
            <div className="kv">
              <span>Where</span><b>{where(pick) || 'United States'}</b>
              <span>Paid with</span><b>Your CallFire credit</b>
              {wallet?.credits != null && <><span>Credit left</span><b>{wallet.credits.toLocaleString()}</b></>}
              <span>Last one you bought cost</span><b>{price ?? 'No past order found'}</b>
            </div>
            <p className="tipline">This spends real money, and the number renews every billing period until you release it. CallFire doesn't show HQ the exact price before the order. Its price list has local numbers at $10 a month on pay as you go, or $2.50 on the Lite plan.</p>
            <label>Website (optional)
              <select value={siteId} onChange={(e) => setSiteId(e.target.value)}><option value="">Choose later</option>{websites.map((w) => <option key={w.id} value={w.id}>{w.name}</option>)}</select>
            </label>
            {!live && <p className="muted">These are sample numbers, so nothing can be bought.</p>}
            {buyErr && <div className="err">{buyErr}</div>}
            <div className="row">
              <button className="btn ghost" disabled={busy} onClick={() => setPick(null)}>Go back</button>
              <button className="btn" disabled={busy || !live} onClick={buy}>{busy ? 'Buying…' : 'Yes, buy this number'}</button>
            </div>
          </div>
        )}
      </Modal>
    </>
  )
}
