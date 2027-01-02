import { useState } from 'react'
import { useData } from '../lib/data'
import { SITE_GOAL as GOAL, SITE_STATUSES } from '../lib/stages'
import { webAddress } from '../lib/url'

// A website's record: its name, address, status, repo and note. Adds one, or edits the one with this id.
export default function WebsiteForm({ initial, onSaved, onDeleted }) {
  const { websites, live, change } = useData()
  const [form, setForm] = useState(initial)
  const [deleting, setDeleting] = useState(false)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  const save = async (e) => {
    e.preventDefault()
    const url = webAddress(form.url)
    if (form.url.trim() && !url) return setErr('That web address does not look right.')
    setBusy(true)
    setErr('')
    try {
      const repo = form.repo.trim().replace(/^(https?:\/\/)?(www\.)?github\.com\//, '').replace(/\/$/, '')
      const { id, name, status, note, counts } = form
      const existing = websites.find((site) => site.id === id)
      const site = { cities: 0, territories: 0, ...existing, id: id || `new-${Date.now()}`, name, status, note, counts, url, repo }
      await change(
        (d) => ({ websites: id ? d.websites.map((w) => (w.id === id ? site : w)) : [...d.websites, site] }),
        { action: 'saveSite', id, name, url, status, note, counts, repo: repo && `https://github.com/${repo}` },
      )
      onSaved()
    } catch (e) {
      setErr(`Not saved. ${e.message}.`)
      setBusy(false)
    }
  }

  const remove = async () => {
    setBusy(true)
    setErr('')
    try {
      // The live list drops it once Airtable has, so this form is still here to say if that failed.
      await change((d) => live ? {} : ({ websites: d.websites.filter((w) => w.id !== form.id) }), { action: 'deleteSite', id: form.id })
      onDeleted()
    } catch (e) {
      setErr(`Not deleted. ${e.message}.`)
      setBusy(false)
    }
  }

  if (deleting) return (
    <div className="form">
      <p>{live ? `This removes ${initial.name} from HQ and from your Airtable Sites table. The website itself and its GitHub repo stay as they are.` : 'This removes the record from this preview session.'}</p>
      {live && !!initial.territories && <p>Its {initial.territories} {initial.territories === 1 ? 'territory stays' : 'territories stay'} in Airtable but will no longer be linked to a website.</p>}
      {err && <div className="err">{err}</div>}
      <button className="btn" disabled={busy} onClick={remove}>{busy ? 'Deleting…' : 'Delete website'}</button>
      <button className="btn ghost" disabled={busy} onClick={() => { setDeleting(false); setErr('') }}>Keep it</button>
    </div>
  )

  return (
    <form className="form" onSubmit={save}>
      {form.source && <p className="muted">Start a separate website record with its own name, domain and repo. Add city-specific content and a tracking number before publishing.</p>}
      <label>Name
        <input required maxLength={200} value={form.name} onChange={set('name')} placeholder="Lux Connoisseurs" />
      </label>
      <label>Web address
        <input value={form.url} onChange={set('url')} placeholder="mysite.com" />
      </label>
      <label>Status
        <select value={form.status} onChange={set('status')}>{(SITE_STATUSES.includes(form.status) ? SITE_STATUSES : [form.status, ...SITE_STATUSES]).map((s) => <option key={s}>{s}</option>)}</select>
      </label>
      <label>GitHub repo (optional)
        <input value={form.repo} onChange={set('repo')} placeholder="Jusharra/my-site" />
      </label>
      <label>Note (optional)
        <textarea rows={3} maxLength={5000} value={form.note} onChange={set('note')} />
      </label>
      <label className="check"><input type="checkbox" checked={form.counts} onChange={set('counts')} /> Counts toward my {GOAL} sites</label>
      <p className="muted">{live ? 'Saves to Airtable.' : 'Changes stay in this preview session.'}</p>
      {err && <div className="err">{err}</div>}
      <div className="row">
        <button className="btn" disabled={busy}>{busy ? 'Saving…' : form.source ? 'Save clone draft' : 'Save website'}</button>
        {form.id && <button type="button" className="btn ghost" disabled={busy} onClick={() => { setDeleting(true); setErr('') }}>Delete website</button>}
      </div>
    </form>
  )
}
