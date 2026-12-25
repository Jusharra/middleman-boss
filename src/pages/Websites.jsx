import { useState } from 'react'
import { useData } from '../lib/data'
import { SITE_STATUSES } from '../lib/stages'
import { webAddress } from '../lib/url'
import { Badge, Modal, PageHead, ViewToggle } from '../components/ui'

const GOAL = 10
const tone = (s) => ({ Live: 'green', Building: 'gold' })[s]
const SiteLink = ({ w }) => (w.url ? <a className="link" href={w.url} target="_blank" rel="noreferrer">{w.url.replace(/^https?:\/\/(www\.)?/, '')}</a> : 'Not added')
const RepoLink = ({ w }) => (w.repo ? <a className="link" href={`https://github.com/${w.repo}`} target="_blank" rel="noreferrer">{w.repo}</a> : 'Not added')
const blank = { name: '', url: '', repo: '', status: 'Live', note: '', counts: true }

export default function Websites() {
  const { websites, live, change } = useData()
  const [view, setView] = useState('cards')
  const [form, setForm] = useState(null)
  const [err, setErr] = useState('')
  const [busy, setBusy] = useState(false)
  const counted = websites.filter((w) => w.counts).length
  const others = websites.length - counted
  const set = (key) => (e) => setForm({ ...form, [key]: e.target.type === 'checkbox' ? e.target.checked : e.target.value })

  const save = async (e) => {
    e.preventDefault()
    const url = webAddress(form.url)
    if (!url) return setErr('That web address does not look right.')
    setBusy(true)
    setErr('')
    try {
      const repo = form.repo.trim().replace(/^(https?:\/\/)?(www\.)?github\.com\//, '').replace(/\/$/, '')
      const site = { ...form, id: `new-${Date.now()}`, url, repo, cities: 0, territories: 0 }
      await change((d) => ({ websites: [...d.websites, site] }), { action: 'addSite', ...form, repo: repo && `https://github.com/${repo}` })
      setForm(null)
    } catch (e) {
      setErr(`Not saved. ${e.message}.`)
    } finally {
      setBusy(false)
    }
  }

  return (
    <>
      <PageHead title="Websites" sub={`${counted} of ${GOAL} sites${others ? ` · ${others} outside the ${GOAL}` : ''}`}>
        <ViewToggle value={view} onChange={setView} />
        <button className="btn" onClick={() => { setErr(''); setForm(blank) }}>Add website</button>
      </PageHead>
      {view === 'cards' ? (
        <div className="grid3">
          {websites.map((w) => (
            <div key={w.id} className="card site reveal">
              <div className="rowline"><h3>{w.name}</h3><Badge tone={tone(w.status)}>{w.status}</Badge></div>
              <p className="muted">{w.note}</p>
              <div className="kv">
                <span>Site</span><b><SiteLink w={w} /></b>
                <span>Repo</span><b><RepoLink w={w} /></b>
                <span>Cities</span><b>{w.cities}</b>
                <span>Territories</span><b>{w.territories}</b>
                <span>One of the {GOAL}</span><b>{w.counts ? 'Yes' : 'No'}</b>
              </div>
            </div>
          ))}
        </div>
      ) : (
        <div className="card tablecard reveal">
          <table>
            <thead><tr><th>Name</th><th>Status</th><th>Site</th><th>Repo</th><th>In the {GOAL}</th><th>Cities</th><th>Note</th></tr></thead>
            <tbody>{websites.map((w) => <tr key={w.id}><td>{w.name}</td><td><Badge tone={tone(w.status)}>{w.status}</Badge></td><td><SiteLink w={w} /></td><td><RepoLink w={w} /></td><td>{w.counts ? 'Yes' : 'No'}</td><td>{w.cities}</td><td>{w.note}</td></tr>)}</tbody>
          </table>
        </div>
      )}
      <Modal open={!!form} onClose={() => setForm(null)} title="Add website">
        {form && (
          <form className="form" onSubmit={save}>
            <label>Name
              <input required maxLength={200} value={form.name} onChange={set('name')} placeholder="Lux Connoisseurs" />
            </label>
            <label>Web address
              <input required value={form.url} onChange={set('url')} placeholder="mysite.com" />
            </label>
            <label>Status
              <select value={form.status} onChange={set('status')}>{SITE_STATUSES.map((s) => <option key={s}>{s}</option>)}</select>
            </label>
            <label>GitHub repo (optional)
              <input value={form.repo} onChange={set('repo')} placeholder="Jusharra/my-site" />
            </label>
            <label>Note (optional)
              <input maxLength={1000} value={form.note} onChange={set('note')} />
            </label>
            <label className="check"><input type="checkbox" checked={form.counts} onChange={set('counts')} /> Counts toward my {GOAL} sites</label>
            <p className="muted">{live ? 'Saves to Airtable.' : 'Sample data, so nothing is saved.'}</p>
            {err && <div className="err">{err}</div>}
            <button className="btn" disabled={busy}>{busy ? 'Saving…' : 'Save website'}</button>
          </form>
        )}
      </Modal>
    </>
  )
}
