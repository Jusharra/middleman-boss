const API = 'https://www.googleapis.com/drive/v3'
export const DRIVE_SCOPE = 'https://www.googleapis.com/auth/drive.file'
export const IMAGE_TYPES = ['image/png', 'image/jpeg', 'image/webp']
const FOLDER = 'application/vnd.google-apps.folder'
const fields = 'id,name,mimeType,webViewLink,parents'
const queryValue = (value) => `'${String(value).replace(/\\/g, '\\\\').replace(/'/g, "\\'")}'`
const property = (key, value) => `appProperties has { key=${queryValue(key)} and value=${queryValue(value)} }`

export function driveClient(token, request = fetch) {
  async function call(path, { query, body } = {}) {
    const url = `${API}/${path}${query ? `?${new URLSearchParams(query)}` : ''}`
    const response = await request(url, {
      method: body ? 'POST' : 'GET',
      headers: {
        Authorization: `Bearer ${token}`,
        ...(body && { 'Content-Type': 'application/json' }),
      },
      ...(body && { body: JSON.stringify(body) }),
      signal: AbortSignal.timeout(25_000),
    })
    if (!response.ok) {
      const message = response.status === 401 ? 'Your Google Drive connection expired. Reconnect and try again.'
        : response.status === 403 ? 'Google Drive did not allow that action. Confirm you can download and copy the selected file.'
          : `Google Drive returned an error (${response.status}).`
      throw Object.assign(new Error(message), { status: response.status })
    }
    return response
  }

  async function find(...clauses) {
    const query = { q: ['trashed = false', ...clauses].join(' and '), fields: `files(${fields})`, pageSize: '2' }
    const { files = [] } = await (await call('files', { query })).json()
    return files[0]
  }

  async function findOrCreateFolder(name, key, value, parent) {
    const folder = await find(`mimeType = '${FOLDER}'`, property(key, value), ...(parent ? [`${queryValue(parent)} in parents`] : []))
    if (folder) return folder
    return (await call('files', { query: { fields, ignoreDefaultVisibility: 'true' }, body: {
      name, mimeType: FOLDER, appProperties: { [key]: value }, ...(parent && { parents: [parent] }),
    } })).json()
  }

  return {
    async siteFolder(siteId, name) {
      const root = await findOrCreateFolder('Middleman HQ Website Media', 'middlemanLibrary', 'website-media-v1')
      return findOrCreateFolder(name.trim() || 'Untitled website', 'middlemanSiteId', siteId, root.id)
    },
    async prepareImage(fileId) {
      const path = `files/${encodeURIComponent(fileId)}`
      const file = await (await call(path, { query: { fields: `${fields},size,capabilities(canCopy,canDownload)`, supportsAllDrives: 'true' } })).json()
      if (!IMAGE_TYPES.includes(file.mimeType)) throw new Error('Choose a PNG, JPEG, or WebP image from Drive.')
      if (Number(file.size) > 20_000_000) throw new Error('Choose a Drive image under 20 MB.')
      if (file.capabilities?.canDownload === false) throw new Error('This Drive image cannot be downloaded.')
      const blob = await (await call(path, { query: { alt: 'media', supportsAllDrives: 'true' } })).blob()
      if (blob.size > 20_000_000) throw new Error('Choose a Drive image under 20 MB.')
      return { file, blob }
    },
    async keepImage(file, folderId) {
      if (file.parents?.includes(folderId)) return file
      const found = await find(`${queryValue(folderId)} in parents`, property('middlemanSourceId', file.id))
      if (found) return found
      if (file.capabilities?.canCopy === false) throw new Error('This image can be viewed, but Drive does not allow it to be copied.')
      return (await call(`files/${encodeURIComponent(file.id)}/copy`, {
        query: { fields, supportsAllDrives: 'true', ignoreDefaultVisibility: 'true', copyComments: 'false' },
        body: { name: file.name, parents: [folderId], appProperties: { middlemanSourceId: file.id } },
      })).json()
    },
  }
}

let scripts
function loadScript(src) {
  return new Promise((resolve, reject) => {
    const script = document.createElement('script')
    script.src = src
    script.async = true
    script.onload = resolve
    script.onerror = () => { script.remove(); reject(new Error('Could not load Google Drive. Try again.')) }
    document.head.append(script)
  })
}

export function loadDrivePicker() {
  if (!scripts) {
    scripts = Promise.all([
      window.google?.accounts?.oauth2 ? null : loadScript('https://accounts.google.com/gsi/client'),
      window.gapi ? null : loadScript('https://apis.google.com/js/api.js'),
    ]).then(() => new Promise((resolve, reject) => {
      window.gapi.load('picker', { callback: resolve, onerror: () => reject(new Error('Google Picker did not load.')), timeout: 12_000, ontimeout: () => reject(new Error('Google Picker took too long to load.')) })
    })).catch((error) => { scripts = undefined; throw error })
  }
  return scripts
}

export function authorizeDrive(clientId) {
  return new Promise((resolve, reject) => {
    const oauth = window.google.accounts.oauth2
    const client = oauth.initTokenClient({
      client_id: clientId,
      scope: DRIVE_SCOPE,
      callback: (response) => {
        if (response.error || !response.access_token || !oauth.hasGrantedAllScopes(response, DRIVE_SCOPE)) {
          reject(new Error('Access to selected Google Drive files was not granted.'))
        } else resolve({ token: response.access_token, expiresAt: Date.now() + (Number(response.expires_in) || 3600) * 1000 })
      },
      error_callback: () => reject(new Error('Google authorization was closed or blocked.')),
    })
    client.requestAccessToken({ prompt: '' })
  })
}

export function chooseDriveImage({ token, key, project }) {
  return new Promise((resolve, reject) => {
    const picker = window.google.picker
    const view = new picker.DocsView(picker.ViewId.DOCS).setMimeTypes(IMAGE_TYPES.join(',')).setIncludeFolders(true)
    const dialog = new picker.PickerBuilder()
      .setAppId(project).setDeveloperKey(key).setOAuthToken(token).setOrigin(window.location.origin)
      .addView(view)
      .setCallback((result) => {
        if (result[picker.Response.ACTION] === picker.Action.CANCEL) resolve(null)
        if (result[picker.Response.ACTION] === picker.Action.PICKED) resolve(result[picker.Response.DOCUMENTS]?.[0]?.[picker.Document.ID] || null)
        if (result[picker.Response.ACTION] === picker.Action.ERROR) reject(new Error('Google Picker could not select the image.'))
      }).build()
    dialog.setVisible(true)
  })
}

export async function imageForPreview(blob) {
  const bitmap = await createImageBitmap(blob)
  try {
    const scale = Math.min(1, 1400 / Math.max(bitmap.width, bitmap.height))
    const canvas = document.createElement('canvas')
    canvas.width = Math.max(1, Math.round(bitmap.width * scale))
    canvas.height = Math.max(1, Math.round(bitmap.height * scale))
    canvas.getContext('2d').drawImage(bitmap, 0, 0, canvas.width, canvas.height)
    return canvas.toDataURL('image/webp', 0.84)
  } finally {
    bitmap.close()
  }
}
