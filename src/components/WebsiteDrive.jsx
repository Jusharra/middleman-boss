import { createContext, useContext, useEffect, useRef, useState } from 'react'
import { Folder, HardDrive, ImagePlus } from 'lucide-react'
import { Badge, Modal } from './ui'
import { chooseDriveImage, driveClient, imageForPreview } from '../lib/websiteDrive'
import { drivePickerConfig, drivePreviewMode as demo, GoogleDriveConnectionButton, useDriveConnection } from './GoogleDriveConnection'
const context = createContext(null)
export const useWebsiteDrive = () => useContext(context)

const sampleFiles = [
  { id: 'demo-logo', name: 'Sample company logo.png', label: 'CH', kind: 'Logo', background: '#193e41' },
  { id: 'demo-project-before', name: 'Sample project before.png', label: 'Before', kind: 'Project photo', background: '#4c392e' },
  { id: 'demo-project-after', name: 'Sample project after.png', label: 'After', kind: 'Project photo', background: '#294b56' },
]

function sampleImage(file) {
  const canvas = document.createElement('canvas')
  canvas.width = file.kind === 'Logo' ? 300 : 600
  canvas.height = 280
  const ctx = canvas.getContext('2d')
  ctx.fillStyle = file.background
  ctx.fillRect(0, 0, canvas.width, canvas.height)
  ctx.strokeStyle = '#ddb673'
  ctx.lineWidth = 4
  ctx.strokeRect(17, 17, canvas.width - 34, canvas.height - 34)
  ctx.textAlign = 'center'
  ctx.fillStyle = '#fff5d7'
  ctx.font = 'bold 66px Georgia'
  ctx.fillText(file.label, canvas.width / 2, 143)
  ctx.font = '16px system-ui'
  ctx.fillText('SAMPLE PREVIEW ASSET', canvas.width / 2, 188)
  return canvas.toDataURL('image/png')
}

export function WebsiteDriveProvider({ draft, setDraft, children }) {
  const { token, connected, disconnect, sampleFolders, ensureSampleFolder, error: connectionError } = useDriveConnection()
  const [folder, setFolder] = useState(null)
  const [error, setError] = useState('')
  const [status, setStatus] = useState('')
  const [pending, setPending] = useState(null)
  const [showFolder, setShowFolder] = useState(false)
  const [busy, setBusy] = useState(false)
  const [retry, setRetry] = useState(0)
  const siteId = draft?.id
  const draftName = draft?.name
  const latestSite = useRef(siteId)
  const savedFolder = demo ? sampleFolders.find((item) => item.siteId === siteId)
    : folder?.siteId === siteId && folder?.connection === token ? folder : null
  const currentFolder = connected ? savedFolder : null

  useEffect(() => {
    return () => { latestSite.current = null }
  }, [])

  useEffect(() => {
    latestSite.current = siteId
    setStatus('')
    setError('')
    setPending(null)
    setShowFolder(false)
  }, [siteId])

  useEffect(() => {
    if (demo && connected && siteId) ensureSampleFolder(siteId, draftName, sampleFiles)
  }, [connected, draftName, ensureSampleFolder, siteId])

  useEffect(() => {
    if (!token || !siteId) return
    let cancelled = false
    const create = () => driveClient(token).siteFolder(siteId, draftName)
    const request = navigator.locks ? navigator.locks.request('hq-drive-website-folders', create) : create()
    request.then((value) => {
      if (!cancelled) {
        setFolder({ ...value, siteId, connection: token })
        setError('')
      }
    }).catch((e) => {
      if (!cancelled) {
        if (e.status === 401) disconnect()
        setError(e.message)
      }
    })
    return () => { cancelled = true }
    // A draft keeps its Drive folder when its display name changes.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [token, siteId, retry])

  function attach(selection, file, thumb) {
    if (latestSite.current !== selection.siteId) return
    const asset = { id: file.id, name: file.name, folderId: selection.folderId, sourceId: file.sourceId }
    selection.onChange(thumb)
    setDraft((old) => old?.id === selection.siteId
      ? { ...old, driveAssets: { ...old.driveAssets, [selection.slot]: asset }, driveLibrary: { ...old.driveLibrary, [asset.id]: asset } }
      : old)
    setStatus(`${file.name} saved to the site folder.`)
  }

  async function choose(slot, label, onChange) {
    if (!currentFolder || busy) return
    setStatus('')
    setError('')
    const selection = { slot, label, onChange, siteId, folderId: currentFolder.id }
    if (demo) {
      setPending(selection)
      return
    }
    setBusy(true)
    try {
      const selectedId = await chooseDriveImage({ token, ...drivePickerConfig })
      if (!selectedId) return
      const client = driveClient(token)
      const { file, blob } = await client.prepareImage(selectedId)
      const thumb = await imageForPreview(blob)
      const copyImage = () => client.keepImage(file, selection.folderId)
      const copy = await (navigator.locks ? navigator.locks.request(`hq-drive-copy-${selection.folderId}`, copyImage) : copyImage())
      attach(selection, { ...copy, sourceId: selectedId }, thumb)
    } catch (e) {
      if (e.status === 401) {
        disconnect()
        setFolder(null)
      }
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const unlink = (slot) => {
    if (!draft?.driveAssets?.[slot]) return
    setDraft((old) => {
      const refs = { ...old.driveAssets }
      delete refs[slot]
      return { ...old, driveAssets: refs }
    })
  }
  const assets = currentFolder?.files || []
  return (
    <context.Provider value={{
      enabled: !!currentFolder && (demo || !!token) && !busy,
      choose, unlink, assets: draft?.driveAssets || {},
    }}>
      <div className="card builder-drive">
        <div className="builder-drive-icon"><HardDrive size={20} /></div>
        <div className="builder-drive-copy">
          <strong>Google Drive media</strong> {demo && <Badge tone="gold">Preview data</Badge>}
          {currentFolder ? <p><Folder size={14} /> Middleman HQ Website Media / {currentFolder.name}</p>
            : <p>{connected ? (draft ? 'Preparing this website’s Drive folder…' : 'A folder will be created when you choose a template.') : drivePickerConfig.clientId || demo ? 'Connect Drive to view this website’s folder.' : 'Google Cloud OAuth and Picker configuration needed.'}</p>}
          {(error || connectionError) && <p className="err" role="alert">{error || connectionError}</p>}
          {status && <p className="muted" role="status">{status}</p>}
        </div>
        {demo && currentFolder && <button className="btn ghost" onClick={() => setShowFolder(true)}>View sample folder</button>}
        <GoogleDriveConnectionButton />
        {!demo && token && error && !currentFolder && <button className="btn ghost" onClick={() => setRetry((value) => value + 1)}>Retry folder setup</button>}
        {!demo && currentFolder?.webViewLink && <a className="btn ghost" href={currentFolder.webViewLink} target="_blank" rel="noreferrer">Open folder in Drive</a>}
      </div>
      {children}
      <Modal open={!!pending} onClose={() => setPending(null)} title={`Choose from Drive · ${pending?.label || ''}`} wide>
        <p className="muted">Sample files in this website’s folder. Select one to use it in your draft.</p>
        <div className="builder-drive-grid">{sampleFiles.map((file) => (
          <button className="card builder-drive-file" key={file.id} onClick={() => {
            attach(pending, { id: `${pending.folderId}-${file.id}`, name: file.name, sourceId: file.id }, sampleImage(file))
            setPending(null)
          }}>
            <span style={{ background: file.background }}><ImagePlus size={22} /></span><strong>{file.name}</strong><small>{file.kind}</small>
          </button>
        ))}</div>
      </Modal>
      <Modal open={showFolder} onClose={() => setShowFolder(false)} title={`Drive folder · ${currentFolder?.name || ''}`} wide>
        {assets.length ? <ul className="builder-files">{assets.map((asset) => <li key={asset.id}>{asset.name}</li>)}</ul>
          : <p className="muted">The sample folder is ready. Pick a logo or photo to add a file.</p>}
      </Modal>
    </context.Provider>
  )
}
