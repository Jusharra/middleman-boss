import { createContext, useCallback, useContext, useEffect, useRef, useState } from 'react'
import * as mock from '../data/mock'
import { useAuth } from './auth'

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
  const [data, setData] = useState(demoMode ? mock : null)
  const [live, setLive] = useState(false)
  const [error, setError] = useState('')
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

  useEffect(() => {
    load()
    const back = () => document.visibilityState === 'visible' && Date.now() - loaded.current > STALE && load()
    document.addEventListener('visibilitychange', back)
    return () => document.removeEventListener('visibilitychange', back)
  }, [load])

  // Shows the change right away, saves it when live, then reloads so the page always matches Airtable.
  const change = async (patch, body) => {
    setData((d) => ({ ...d, ...patch(d) }))
    if (!live) return
    try {
      await ask({ method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(body) })
    } finally {
      await load()
    }
  }

  if (!data) {
    return (
      <div className="boot">
        {error ? <div className="card"><p>{error}.</p><button className="btn" onClick={load}>Try again</button></div> : 'Loading your data…'}
      </div>
    )
  }
  return <Ctx.Provider value={{ ...data, live, error, load, change }}>{children}</Ctx.Provider>
}
