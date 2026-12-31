import test from 'node:test'
import assert from 'node:assert/strict'
import { driveClient } from '../src/lib/websiteDrive.js'

function fakeDrive(...responses) {
  const requests = []
  const request = async (url, options) => {
    requests.push({ url: new URL(url), method: options.method, body: options.body ? JSON.parse(options.body) : null })
    assert.equal(options.headers.Authorization, 'Bearer test-token')
    assert(responses.length, 'unexpected Drive request')
    const reply = responses.shift()
    return reply instanceof Response ? reply : Response.json(reply)
  }
  return { drive: driveClient('test-token', request), requests }
}

test('creates a website folder in the media library and reuses existing folders by draft ID', async () => {
  const { drive, requests } = fakeDrive(
    { files: [] }, { id: 'library' }, { files: [] }, { id: 'site-folder' },
    { files: [{ id: 'library' }] }, { files: [{ id: 'site-folder' }] },
  )
  assert.equal((await drive.siteFolder('draft-123', 'Example Company')).id, 'site-folder')
  assert.equal((await drive.siteFolder('draft-123', 'Same Site Renamed')).id, 'site-folder')
  const writes = requests.filter((request) => request.method === 'POST')
  assert.equal(writes.length, 2)
  assert.equal(writes[0].body.name, 'Middleman HQ Website Media')
  assert.deepEqual(writes[1].body.parents, ['library'])
  assert.equal(writes[1].body.appProperties.middlemanSiteId, 'draft-123')
  assert.equal(writes[1].url.searchParams.get('ignoreDefaultVisibility'), 'true')
})

test('new sites use distinct folders under the shared Drive media library', async () => {
  const { drive, requests } = fakeDrive(
    { files: [{ id: 'library' }] }, { files: [] }, { id: 'first-site' },
    { files: [{ id: 'library' }] }, { files: [] }, { id: 'second-site' },
  )
  assert.equal((await drive.siteFolder('draft-one', 'First Website')).id, 'first-site')
  assert.equal((await drive.siteFolder('draft-two', 'Second Website')).id, 'second-site')
  const folderRequests = requests.filter((request) => request.method === 'POST')
  assert.deepEqual(folderRequests.map(({ body }) => body.parents), [['library'], ['library']])
  assert.deepEqual(folderRequests.map(({ body }) => body.appProperties.middlemanSiteId), ['draft-one', 'draft-two'])
})

test('copies selected Drive media once into the site folder without moving the original', async () => {
  const file = { id: 'original', name: 'Logo.png', mimeType: 'image/png', parents: ['elsewhere'], size: '3' }
  const { drive, requests } = fakeDrive(file, new Response('abc'), { files: [] }, { id: 'copy', name: 'Logo.png' }, { files: [{ id: 'copy' }] })
  const prepared = await drive.prepareImage('original')
  assert.equal(await prepared.blob.text(), 'abc')
  assert.equal((await drive.keepImage(prepared.file, 'site-folder')).id, 'copy')
  assert.equal((await drive.keepImage(prepared.file, 'site-folder')).id, 'copy')
  const writes = requests.filter((request) => request.method !== 'GET')
  assert.equal(writes.length, 1)
  assert.match(writes[0].url.pathname, /\/files\/original\/copy$/)
  assert.deepEqual(writes[0].body.parents, ['site-folder'])
  assert.equal(writes[0].body.appProperties.middlemanSourceId, 'original')
})

test('skips copying images already in the site folder and refuses unsupported files', async () => {
  const { drive, requests } = fakeDrive({ id: 'document', mimeType: 'application/pdf' })
  const existing = { id: 'logo', name: 'Logo.png', parents: ['site-folder'] }
  assert.equal(await drive.keepImage(existing, 'site-folder'), existing)
  await assert.rejects(drive.prepareImage('document'), /PNG, JPEG, or WebP/)
  assert.equal(requests.length, 1)
})
