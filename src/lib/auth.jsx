import { createContext, useContext, useEffect, useState } from 'react'
import { session } from './store'

const Ctx = createContext(null)
export const useAuth = () => useContext(Ctx)

// The server answers 501 until GitHub login is set up. The shareable preview and `npm run dev` have no server at all.
async function whoAmI() {
  if (import.meta.env.MODE === 'preview' || import.meta.env.DEV) return { demo: true }
  const res = await fetch('/api/auth/me')
  if (res.status === 501) return { demo: true }
  return { demo: false, user: res.ok ? (await res.json()).user : null }
}

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [demoMode, setDemo] = useState(false)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    whoAmI()
      .catch(() => ({ demo: false, user: null }))
      .then(({ demo, user }) => {
        setDemo(demo)
        setUser(demo ? (import.meta.env.MODE === 'preview' || session.get('demo-user') ? { login: 'demo' } : null) : user)
        setReady(true)
      })
  }, [])

  const api = {
    user,
    ready,
    demoMode,
    signIn() {
      if (!demoMode) return window.location.assign('/api/auth/login')
      session.set('demo-user', '1')
      setUser({ login: 'demo' })
    },
    async signOut() {
      if (demoMode) session.del('demo-user')
      else {
        const res = await fetch('/api/auth/logout', { method: 'POST' })
        if (!res.ok) return
      }
      setUser(null)
    },
  }
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>
}
