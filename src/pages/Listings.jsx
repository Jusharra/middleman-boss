import { useState } from 'react'
import { useData } from '../lib/data'
import { LISTING_STATUSES, byAccount, onGoogle } from '../lib/listings'
import { webAddress } from '../lib/url'
import { Badge, Modal, PageHead } from '../components/ui'

const tone = (s) => ({ Verified: 'green', Pending: 'gold', Suspended: 'red' })[s]
const blank = { name: '', url: '', account: '', status: 'Verified', note: '' }

export default function Listings() {
  const { listings, live, change } = useData()
  const [form, setForm] = useState(null)
  const [doomed, setDoomed] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const groups = byAccount(listings)
  const accounts = groups.map((g) => g.account).filter(Boolean)
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.value })
  const open = (show, what) => { setErr(''); show(what) }

  const run = async (failed, job) => {
    setBusy(true)
    setErr('')
    try {
      await job()
      setForm(null)
      setDoomed(null)
    } catch (e) {
      setErr(`${failed} ${e.message}.`)
    } finally {
      setBusy(false)
    }
  }

  const save = (e) => {
    e.preventDefault()
    const url = webAddress(form.url)
    if (form.url.trim() && !url) return setErr('That link does not look right. Copy it from Google again.')
    const { id, name, status, note } = form
    const account = form.account.trim()
    const row = { id: id || `new-${Date.now()}`, name: name.trim(), url, account, status, note }
    run('Not saved.', () => change(
      (d) => ({ listings: id ? d.listings.map((l) => (l.id === id ? row : l)) : [...d.listings, row] }),
      { action: 'saveListing', ...row, id },
    ))
  }

  const remove = () => run('Not removed.', () => change((d) => ({ listings: d.listings.filter((l) => l.id !== doomed.id) }), { action: 'deleteListing', id: doomed.id }))

  return (
    <>
      <PageHead title="Google Listings" sub={`${listings.length} ${listings.length === 1 ? 'listing' : 'listings'}`}>
        <button className="btn" onClick={() => open(setForm, blank)}>Add listing</button>
      </PageHead>
      {!listings.length && <div className="card reveal"><p className="muted">No listings yet. Click Add listing to put in your first one.</p></div>}
      {groups.map((g) => (
        <section key={g.account.toLowerCase()} className="reveal">
          {!!accounts.length && <h2 className="gap">{g.account || 'No Google account added'}</h2>}
          <div className="grid3">
            {g.listings.map((l) => (
              <div key={l.id} className="card site">
                <div className="rowline"><h3>{l.name}</h3><Badge tone={tone(l.status)}>{LISTING_STATUSES[l.status] || l.status}</Badge></div>
                {l.note && <p className="muted">{l.note}</p>}
                <p><a className="btn" href={onGoogle(l)} target="_blank" rel="noreferrer" aria-label={`${l.url ? 'Open' : 'Find'} ${l.name} on Google`}>{l.url ? 'Open on Google' : 'Find on Google'}</a></p>
                <div className="row">
                  <button className="btn ghost" aria-label={`Edit ${l.name}`} onClick={() => open(setForm, { ...l })}>Edit</button>
                  <button className="btn ghost" aria-label={`Remove ${l.name}`} onClick={() => open(setDoomed, l)}>Remove</button>
                </div>
              </div>
            ))}
          </div>
        </section>
      ))}
      <Modal open={!!form} onClose={() => setForm(null)} title={form?.id ? 'Edit listing' : 'Add listing'}>
        {form && (
          <form className="form" onSubmit={save}>
            <label>Business name on Google
              <input required maxLength={200} value={form.name} onChange={set('name')} />
            </label>
            <label>Link to the listing (optional)
              <input value={form.url} onChange={set('url')} placeholder="Paste the Share link from Google Maps" />
            </label>
            <label>Google account it's under (optional)
              <input list="google-accounts" maxLength={200} value={form.account} onChange={set('account')} placeholder="name@gmail.com" />
            </label>
            <datalist id="google-accounts">{accounts.map((a) => <option key={a} value={a} />)}</datalist>
            <label>Status
              <select value={form.status} onChange={set('status')}>
                {!LISTING_STATUSES[form.status] && <option>{form.status}</option>}
                {Object.entries(LISTING_STATUSES).map(([value, label]) => <option key={value} value={value}>{label}</option>)}
              </select>
            </label>
            <label>Note (optional)
              <textarea rows={3} maxLength={5000} value={form.note} onChange={set('note')} />
            </label>
            <p className="muted">{live ? 'Saves to Airtable.' : 'Sample data, so nothing is saved.'}</p>
            {err && <div className="err">{err}</div>}
            <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save listing'}</button>
          </form>
        )}
      </Modal>
      <Modal open={!!doomed} onClose={() => setDoomed(null)} title={`Remove ${doomed?.name}?`}>
        {doomed && (
          <div className="form">
            <p>This takes it off your list in HQ and Airtable. The listing on Google stays as it is.</p>
            {err && <div className="err">{err}</div>}
            <button className="btn" disabled={busy} onClick={remove}>{busy ? 'Removing…' : 'Remove listing'}</button>
            <button className="btn ghost" onClick={() => setDoomed(null)}>Keep it</button>
          </div>
        )}
      </Modal>
    </>
  )
}
