import { createContext, useCallback, useContext, useEffect, useState } from 'react'
import { session } from '../lib/store'
import { authorizeDrive, loadDrivePicker } from '../lib/websiteDrive'
import { Badge } from './ui'

export const drivePreviewMode = import.meta.env.MODE === 'preview'
export const drivePickerConfig = {
  clientId: import.meta.env.VITE_GOOGLE_DRIVE_CLIENT_ID,
  key: import.meta.env.VITE_GOOGLE_DRIVE_PICKER_KEY,
  project: import.meta.env.VITE_GOOGLE_DRIVE_PROJECT_NUMBER,
}
const configured = Object.values(drivePickerConfig).every(Boolean)
const context = createContext(null)
const sampleKey = 'hq-sample-drive-connection'
const folderKey = 'hq-sample-drive-folders'

function loadSampleFolders() {
  try {
    const result = JSON.parse(session.get(folderKey) || '[]')
    return Array.isArray(result) ? result : []
  } catch {
    return []
  }
}

export const useDriveConnection = () => useContext(context)

export function GoogleDriveConnectionProvider({ children }) {
  const [sampleConnected, setSampleConnected] = useState(() => session.get(sampleKey) !== 'disconnected')
  const [sampleFolders, setSampleFolders] = useState(loadSampleFolders)
  const [access, setAccess] = useState(null)
  const [ready, setReady] = useState(false)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const connected = drivePreviewMode ? sampleConnected : !!access
  const ensureSampleFolder = useCallback((siteId, name, files) => {
    setSampleFolders((old) => old.some((folder) => folder.siteId === siteId) ? old : [
      ...old, { id: `demo-${siteId}`, siteId, name: name || 'Untitled website', files: files.map(({ id, name }) => ({ id, name })) },
    ])
  }, [])

  useEffect(() => {
    if (drivePreviewMode) session.set(folderKey, JSON.stringify(sampleFolders))
  }, [sampleFolders])

  const prepare = useCallback(async () => {
    if (!configured || drivePreviewMode) return
    setError('')
    setBusy(true)
    try {
      await loadDrivePicker()
      setReady(true)
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }, [])

  useEffect(() => {
    if (!access) return
    const timer = setTimeout(() => {
      setAccess(null)
      setError('Your Drive session expired. Reconnect to continue.')
    }, Math.max(0, access.expiresAt - Date.now()))
    return () => clearTimeout(timer)
  }, [access])

  async function connect() {
    setError('')
    if (drivePreviewMode) {
      session.set(sampleKey, 'connected')
      setSampleConnected(true)
      return
    }
    setBusy(true)
    try {
      setAccess(await authorizeDrive(drivePickerConfig.clientId))
    } catch (e) {
      setError(e.message)
    } finally {
      setBusy(false)
    }
  }

  const disconnect = () => {
    setError('')
    setAccess(null)
    if (drivePreviewMode) {
      session.set(sampleKey, 'disconnected')
      setSampleConnected(false)
    }
  }

  return <context.Provider value={{ token: access?.token, ready, connected, busy, error, prepare, connect, disconnect, sampleFolders, ensureSampleFolder }}>{children}</context.Provider>
}

export function GoogleDriveConnectionRow() {
  const drive = useDriveConnection()
  const description = drivePreviewMode ? 'Sample account · One folder per website'
    : configured ? 'One account for your website media folders' : 'Google Cloud OAuth and Picker configuration needed'
  return (
    <div className="rowline" id="google-drive">
      <div>
        <b>Google Drive</b>
        <small>{description}</small>
      </div>
      <Badge tone={drive.connected ? 'green' : 'gray'}>{drive.connected ? (drivePreviewMode ? 'Sample connected' : 'Connected') : 'Not connected'}</Badge>
    </div>
  )
}

export function GoogleDriveConnectionButton() {
  const { ready, connected, busy, prepare, connect, disconnect } = useDriveConnection()
  useEffect(() => {
    if (!ready) prepare()
  }, [prepare, ready])
  if (!drivePreviewMode && !configured) return null
  return (
    <button className="btn ghost" disabled={busy}
      onClick={connected ? disconnect : drivePreviewMode || ready ? connect : prepare}>
      {busy ? 'Loading…' : connected ? 'Disconnect Google Drive' : drivePreviewMode ? 'Connect sample Drive' : ready ? 'Connect Google Drive' : 'Load Google Drive'}
    </button>
  )
}
