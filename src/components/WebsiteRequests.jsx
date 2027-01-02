import { useEffect, useState } from 'react'
import { Badge } from './ui'
import { hqRequest } from '../lib/draftSync'

const demo = import.meta.env.MODE === 'preview'
const sample = { connected: true, email: '', sites: [{ id: '1', name: 'Sample site', found: true, forms: 1, requests: 2, on: true }, { id: '2', name: 'Older sample site', found: true, forms: 0, on: false }] }

function status({ found, forms, requests, on }) {
  if (!found) return 'Not found in your Netlify account'
  const count = `${requests} ${requests === 1 ? 'request' : 'requests'} so far`
  if (!forms) return on ? 'On. Netlify has not seen a form on it yet' : 'No Netlify form on it yet'
  return on ? count : `${count}. HQ does not get them yet`
}

// Where quote and contact requests from your websites go.
export default function WebsiteRequests({ live }) {
  const [data, setData] = useState(demo ? sample : null)
  const [email, setEmail] = useState('')
  const [busy, setBusy] = useState('')
  const [note, setNote] = useState('')
  const [error, setError] = useState('')
  const real = live && !demo
  const load = () => hqRequest('/api/site-forms').then((next) => { setData(next); setEmail(next.email) })
  useEffect(() => { if (real) load().catch((failure) => setError(failure.message)) }, [real])

  async function run(key, body, done) {
    setBusy(key)
    setError('')
    setNote('')
    try {
      const result = await hqRequest('/api/site-forms', body)
      const problems = result.warnings?.length ? result.warnings.join(' ') : result.warning
      if (problems) setError(problems)
      else setNote(done)
      await load()
    } catch (failure) { setError(failure.message) } finally { setBusy('') }
  }

  return <div className="card reveal" id="website-requests">
    <h3>Website requests</h3>
    <p>Quote and contact forms use Netlify Forms. Each request goes to this email and becomes a new lead in Clients. Your websites never show this email.</p>
    <form className="form" onSubmit={(event) => { event.preventDefault(); run('email', { action: 'email', email }, `Saved. If ${email} is not in your Netlify team, Netlify may first send it an email with a Confirm button.`) }}>
      <label>Send requests to<input type="email" value={email} onChange={(event) => setEmail(event.target.value)} placeholder="you@example.com" maxLength={200} required /></label>
      <button className="btn" disabled={!real || !!busy}>{busy === 'email' ? 'Saving…' : 'Save email'}</button>
    </form>
    {note && <p role="status">{note}</p>}
    {error && <p className="err" role="alert">{error}</p>}
    {data && !data.connected && <p className="muted">Connect Netlify once on the Launch section of the Website Builder. Then your websites show here.</p>}
    {data?.sites.map((site) => <div key={site.id} className="rowline"><div><b>{site.name}</b><small>{status(site)}</small></div>
      {site.on ? <Badge tone="green">On</Badge> : site.found && site.forms > 0 && <button className="btn ghost" disabled={!real || !!busy} onClick={() => run(site.id, { action: 'on', site: site.id }, `${site.name} now sends its requests to HQ.`)}>{busy === site.id ? 'Turning on…' : 'Turn on'}</button>}
    </div>)}
  </div>
}
