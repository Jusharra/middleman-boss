import { useState } from 'react'
import { webPhoto } from '../lib/siteEditor'
import { useWebsiteDrive } from './WebsiteDrive'

// One photo: upload it from the computer or phone, or choose it from Google Drive. The same field is used for every photo on every website.
// `onChange` gets the photo as a data address, and may take its time to keep it.
export default function PhotoField({ label, value, show = '', onChange, assetKey }) {
  const [error, setError] = useState('')
  const [busy, setBusy] = useState(false)
  const drive = useWebsiteDrive()
  const keep = async (data) => {
    setError('')
    setBusy(true)
    try { await onChange(data) } catch (failure) { setError(failure.message) } finally { setBusy(false) }
  }
  const load = async (event) => {
    const [file] = event.target.files
    event.target.value = ''
    if (!file) return
    let data
    // A large photo is made smaller. WebP keeps a see-through logo see-through.
    try { data = await webPhoto(file, file.type === 'image/jpeg' ? 'image/jpeg' : 'image/webp').catch(() => webPhoto(file, file.type)) } catch (failure) { setError(failure.message); return }
    await keep(data)
    drive?.unlink(assetKey)
  }
  return <div className="builder-upload">
    <label>{label}<input type="file" accept="image/png,image/jpeg,image/webp" disabled={busy} onChange={load} /></label>
    {(show || value) && <img className="builder-thumb" src={show || value} alt="" />}
    <div className="row builder-upload-actions">
      <button type="button" className="btn ghost" aria-label={`Choose ${label.toLowerCase()} from Drive`} disabled={!drive?.enabled || busy} onClick={() => drive.choose(assetKey, label, keep)}>Choose from Drive</button>
      {value && <button type="button" className="btn ghost" disabled={busy} onClick={() => { onChange(''); drive?.unlink(assetKey) }}>Remove image</button>}
      {busy && <span className="muted">Saving…</span>}
    </div>
    {drive?.assets[assetKey] && <span className="muted">{drive.assets[assetKey].name}</span>}
    {error && <span role="alert" className="muted">{error}</span>}
  </div>
}
