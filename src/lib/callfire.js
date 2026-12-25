// Talks to /api/callfire. Errors carry words that can be shown as they are.
async function ask(query, options) {
  const res = await fetch(`/api/callfire${query}`, options).catch(() => null)
  if (!res) throw new Error('Could not reach the server')
  const body = await res.json().catch(() => ({}))
  if (res.status === 401) window.location.reload()
  if (!res.ok) throw new Error(body.error || 'Something went wrong')
  return body
}

export const read = (query) => ask(query)
export const change = (action, body) => ask('', { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify({ action, ...body }) })
export const uploadSound = (file) => {
  const type = /\.mp3$/i.test(file.name) ? 'audio/mpeg' : /\.wav$/i.test(file.name) ? 'audio/wav' : ''
  if (!type) return Promise.reject(new Error('Choose an .mp3 or .wav file'))
  if (file.size > 4_000_000) return Promise.reject(new Error('Audio files can be up to 4 MB'))
  return ask(`?upload=${encodeURIComponent(file.name)}`, { method: 'POST', headers: { 'Content-Type': type }, body: file })
}
