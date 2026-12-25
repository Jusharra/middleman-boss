import { useEffect, useState } from 'react'
import { useLocation } from 'react-router-dom'
import { useAuth, demoMode } from '../lib/auth'
import { Badge, PageHead } from '../components/ui'

export default function Settings() {
  const { user, changePassword, linkEmail } = useAuth()
  const [pw, setPw] = useState('')
  const [em, setEm] = useState('')
  const [msg, setMsg] = useState('')

  const { hash } = useLocation()
  useEffect(() => {
    if (hash) document.querySelector(hash + ' input')?.focus()
  }, [hash])

  const run = async (fn, v) => {
    const { error } = await fn(v)
    setMsg(error || 'Saved. Check your email if a confirmation is required.')
  }

  return (
    <>
      <PageHead title="Settings" sub="Profile and connections" />
      <div className="grid2">
        <div className="card reveal" id="profile">
          <h3>Profile</h3>
          <div className="kv"><span>Signed in as</span><b>{user?.email}</b></div>
        </div>
        <div className="card reveal" id="password">
          <h3>Change password</h3>
          <input type="password" placeholder="New password" value={pw} onChange={(e) => setPw(e.target.value)} />
          <button className="btn" disabled={pw.length < 8} onClick={() => run(changePassword, pw)}>Update password</button>
        </div>
        <div className="card reveal" id="email">
          <h3>Link email</h3>
          <input type="email" placeholder="New email" value={em} onChange={(e) => setEm(e.target.value)} />
          <button className="btn" disabled={!em} onClick={() => run(linkEmail, em)}>Update email</button>
        </div>
        <div className="card reveal">
          <h3>Connections</h3>
          {[['Airtable', 'Data'], ['CallFire', 'Numbers and calls'], ['Make', 'Automations'], ['Supabase', 'Login']].map(([n, d]) => (
            <div key={n} className="rowline"><div><b>{n}</b><small>{d}</small></div><Badge tone={n === 'Supabase' && !demoMode ? 'green' : 'gray'}>{n === 'Supabase' && !demoMode ? 'Connected' : 'Not connected'}</Badge></div>
          ))}
        </div>
      </div>
      {msg && <div className="toast">{msg}</div>}
    </>
  )
}
