import { createContext, useContext, useEffect, useState } from 'react'
import { session } from './store'
import { createClient } from '@supabase/supabase-js'

const url = import.meta.env.VITE_SUPABASE_URL
const key = import.meta.env.VITE_SUPABASE_ANON_KEY
export const supabase = url && key ? createClient(url, key) : null
export const demoMode = !supabase

const Ctx = createContext(null)
export const useAuth = () => useContext(Ctx)

export function AuthProvider({ children }) {
  const [user, setUser] = useState(null)
  const [ready, setReady] = useState(false)

  useEffect(() => {
    if (!supabase) {
      setUser(session.get('demo-user') ? { email: 'you@demo.local' } : null)
      setReady(true)
      return
    }
    supabase.auth.getSession().then(({ data }) => {
      setUser(data.session?.user ?? null)
      setReady(true)
    })
    const { data: sub } = supabase.auth.onAuthStateChange((_e, session) => setUser(session?.user ?? null))
    return () => sub.subscription.unsubscribe()
  }, [])

  const api = {
    user,
    ready,
    async signIn(email, password) {
      if (!supabase) {
        session.set('demo-user', '1')
        setUser({ email: 'you@demo.local' })
        return {}
      }
      const { error } = await supabase.auth.signInWithPassword({ email, password })
      return { error: error?.message }
    },
    async signOut() {
      if (!supabase) {
        session.del('demo-user')
        setUser(null)
        return
      }
      await supabase.auth.signOut()
    },
    async changePassword(password) {
      if (!supabase) return { error: 'Demo mode: connect Supabase to change your password.' }
      const { error } = await supabase.auth.updateUser({ password })
      return { error: error?.message }
    },
    async linkEmail(email) {
      if (!supabase) return { error: 'Demo mode: connect Supabase to change your email.' }
      const { error } = await supabase.auth.updateUser({ email })
      return { error: error?.message }
    },
  }
  return <Ctx.Provider value={api}>{children}</Ctx.Provider>
}
