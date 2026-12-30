import { createContext, useCallback, useContext, useEffect, useMemo, useRef, useState } from 'react'
import * as mock from '../data/mock'
import { websiteSnapshot } from '../data/websiteSnapshot'
import { useAuth } from './auth'
import { withPhone } from './phone'

const Ctx = createContext(null)
export const useData = () => useContext(Ctx)

const STALE = 60_000

async function ask(options) {
  const res = await fetch('/api/data', options)
  const body = await res.json().catch(() => ({}))
  if (res.status === 401) window.location.reload()
  if (!res.ok) throw Object.assign(new Error(body.error || 'Could not reach the server'), { status: res.status })
  return body
}

// Sample data shows only in demo mode or before Airtable is connected. If Airtable fails, the pages say so instead.
export function DataProvider({ children }) {
  const { demoMode } = useAuth()
  const [data, setData] = useState(demoMode ? { ...mock, ...websiteSnapshot?.data } : null)
  const [live, setLive] = useState(false)
  const [error, setError] = useState('')
  const [phone, setPhone] = useState({ loading: !demoMode })
  const loaded = useRef(0)

  const load = useCallback(async () => {
    if (demoMode) return
    loaded.current = Date.now()
    try {
      setData(await ask())
      setLive(true)
      setError('')
    } catch (e) {
      if (e.status === 501) setData(mock)
      else setError(e.message)
    }
  }, [demoMode])

  // CallFire loads on its own so the pages never wait for it. An old copy stays up if a refresh fails.
  const loadPhone = useCallback(async () => {
    if (demoMode) return
    try {
      const res = await fetch('/api/callfire')
      const body = await res.json()
      setPhone((old) => (body.numbers || !old.numbers ? body : { ...old, error: body.error }))
    } catch {
      setPhone((old) => ({ ...old, loading: false, error: 'Could not reach CallFire' }))
    }
  }, [demoMode])

  useEffect(() => {
    load()
    loadPhone()
    const back = () => {
      if (document.visibilityState !== 'visible' || Date.now() - loaded.current < STALE) return
      load()
      loadPhone()
    }
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [load, loadPhone])

  // Shows the change right away, saves it when live, then reloads so the page always matches Airtable.
  // A long list is saved as several smaller requests, so body can also be an array.
  const change = async (patch, body) => {
    setData((d) => ({ ...d, ...patch(d) }))
    if (!live) return
    try {
      for (const part of [body].flat()) await ask({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(part) })
    } finally {
      await load()
    }
  }

  const shown = useMemo(() => (data && live ? withPhone(data, phone) : data), [data, live, phone])

  if (!data) {
    return (
      <div className="boot">
        {error ? <div className="card"><p>{error}.</p><button className="btn" onClick={load}>Try again</button></div> : 'Loading your data…'}
      </div>
    )
  }
  return <Ctx.Provider value={{ ...shown, live, error, load, change, phone, loadPhone }}>{children}</Ctx.Provider>
}
