import { useEffect, useState } from 'react'
import { demoRankings } from '../data/rankings'
import { websitePreviewCalls } from '../data/websitePreview'
import { websiteSnapshot } from '../data/websiteSnapshot'
import { digits } from './phone'
import { webAddress } from './url'

export function useWebsiteKeywords(live) {
  const [result, setResult] = useState({ keywords: [], status: 'loading' })
  useEffect(() => {
    if (!live) return
    const controller = new AbortController()
    fetch('/api/rankings', { signal: controller.signal })
      .then((response) => {
        if (!response.ok) throw new Error('Could not load rankings')
        return response.json()
      })
      .then(({ keywords, connected }) => setResult({ keywords: keywords || [], status: connected ? 'ready' : 'disconnected' }))
      .catch((error) => {
        if (error.name !== 'AbortError') setResult({ keywords: [], status: 'error' })
      })
    return () => controller.abort()
  }, [live])
  return live ? result : { keywords: websiteSnapshot?.keywords ?? demoRankings.keywords, status: 'ready' }
}

export function websiteCallContext(live, calls, phone) {
  if (live) return { activity: calls, status: phone.loading ? 'Loading call activity…' : phone.error ? 'CallFire is unavailable.' : '', asOf: new Date() }
  if (!websiteSnapshot) return { activity: websitePreviewCalls, status: '', asOf: new Date() }
  return {
    activity: calls,
    status: websiteSnapshot.callFire ? '' : 'CallFire data unavailable in this preview.',
    asOf: new Date(websiteSnapshot.capturedAt),
  }
}

export function siteNumbers(site, numbers) {
  return numbers.filter((number) => number.siteId ? number.siteId === site.id : number.site === site.name)
}

export function siteCalls(site, calls, numbers) {
  const ids = new Set(numbers.map((number) => number.id))
  const phones = new Set(numbers.map((number) => digits(number.number)).filter(Boolean))
  return calls.filter((call) => {
    if (call.siteId) return call.siteId === site.id
    if (call.site) return call.site === site.name
    return ids.has(call.numberId) || phones.has(digits(call.tracking))
  })
}

export function monthTotals(calls, today = new Date()) {
  const month = (offset) => {
    const first = new Date(today.getFullYear(), today.getMonth() + offset, 1)
    const next = new Date(today.getFullYear(), today.getMonth() + offset + 1, 1)
    const rows = calls.filter(({ date }) => new Date(date) >= first && new Date(date) < next)
    return {
      rows,
      count: rows.length,
      answered: rows.filter((call) => call.status === 'Answered').length,
      missed: rows.filter((call) => call.status === 'Missed').length,
      seconds: rows.reduce((sum, call) => sum + (Number(call.duration) || 0), 0),
      label: first.toLocaleDateString(undefined, { month: 'long', year: 'numeric' }),
    }
  }
  return [month(0), month(-1)]
}

export function durationLabel(seconds) {
  const hours = Math.floor(seconds / 3600)
  const minutes = Math.floor(seconds % 3600 / 60)
  if (hours) return `${hours}h ${minutes}m`
  if (minutes) return `${minutes}m ${seconds % 60}s`
  return `${seconds}s`
}

export const bestPosition = (keyword) => keyword.position ?? Infinity

export function siteDomain(site) {
  const url = webAddress(site.url)
  return url ? new URL(url).hostname.replace(/^www\./, '') : ''
}
