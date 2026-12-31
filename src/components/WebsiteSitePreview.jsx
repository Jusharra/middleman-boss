import { useEffect, useState } from 'react'
import { ExternalLink } from 'lucide-react'

const demo = import.meta.env.MODE === 'preview'
const example = {
  number: 1,
  state: 'ready',
  githubUrl: 'https://github.com/Jusharra/middleman-boss/pull/1',
  previewUrl: 'https://deploy-preview-1--middleman-boss.netlify.app/',
}

async function previewRequest(url, options) {
  const response = await fetch(url, options)
  const data = await response.json().catch(() => null)
  if (!response.ok || !data) throw new Error(data?.error || 'HQ could not reach the preview service. Try again.')
  return data
}

export default function WebsiteSitePreview({ draft }) {
  const [result, setResult] = useState(null)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState('')
  const [polling, setPolling] = useState(false)

  useEffect(() => {
    if (!polling || !result?.number) return
    const controller = new AbortController()
    let timer
    let attempts = 0
    const poll = async () => {
      try {
        const next = await previewRequest(`/api/site-preview?number=${result.number}`, { signal: controller.signal })
        if (controller.signal.aborted) return
        setResult(next)
        if (next.state === 'building' && ++attempts < 36) timer = setTimeout(poll, 5000)
        else setPolling(false)
      } catch (failure) {
        if (controller.signal.aborted) return
        setError(failure.message)
        setPolling(false)
      }
    }
    timer = setTimeout(poll, 2000)
    return () => { controller.abort(); clearTimeout(timer) }
  }, [polling, result?.number])

  async function generate() {
    setBusy(true)
    setPolling(false)
    setError('')
    try {
      const next = demo ? example : await previewRequest('/api/site-preview', {
        method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(draft),
      })
      setResult(next)
      setPolling(next.state === 'building')
    } catch (failure) {
      setError(failure.message)
    } finally {
      setBusy(false)
    }
  }

  return <div className="builder-release">
    <button type="button" className="btn builder-icon-button" disabled={busy || polling} onClick={generate}>
      {busy ? 'Generating preview…' : polling ? 'Building Netlify preview…' : 'Generate Netlify preview'}
    </button>
    {demo && !result && <small className="muted">Demo uses an existing sample deploy.</small>}
    {error && <small className="err" role="alert">{error}</small>}
    {result && <div className="builder-release-result">
      <small className="muted" role="status">{demo ? 'Sample deploy ready.' : result.state === 'ready' ? 'Netlify preview ready.' : result.state === 'failed' ? 'Netlify reported a build failure. See the GitHub checks.' : 'GitHub draft created. Netlify is building the preview.'}</small>
      <div className="row">
        <a className="btn ghost builder-icon-button" href={result.githubUrl} target="_blank" rel="noreferrer">GitHub draft <ExternalLink size={13} /></a>
        {result.state === 'ready' && <a className="btn ghost builder-icon-button" href={result.previewUrl} target="_blank" rel="noreferrer">Open Netlify preview <ExternalLink size={13} /></a>}
        {result.state === 'building' && !polling && <button className="btn ghost" type="button" onClick={() => { setError(''); setPolling(true) }}>Check status</button>}
      </div>
    </div>}
  </div>
}
