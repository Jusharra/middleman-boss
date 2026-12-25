import { useEffect, useState } from 'react'
import { useAuth } from '../lib/auth'
import { useData } from '../lib/data'
import { Badge, PageHead } from '../components/ui'

export default function Settings() {
  const { user, demoMode, signOut } = useAuth()
  const { live, error } = useData()
  const [phone, setPhone] = useState({})
  useEffect(() => {
    if (!demoMode) fetch('/api/callfire').then((r) => r.json()).then(setPhone).catch(() => setPhone({ error: 'Could not check CallFire' }))
  }, [demoMode])
  const connections = [['Airtable', 'Data', live && !error], ['CallFire', phone.error || 'Numbers and calls', phone.connected], ['GitHub', 'Login', !demoMode]]

  return (
    <>
      <PageHead title="Settings" sub="Profile and connections" />
      <div className="grid2">
        <div className="card reveal" id="profile">
          <h3>Profile</h3>
          <div className="kv"><span>Signed in as</span><b>{user?.login}</b></div>
          <p>Your password, email and two-factor code are managed in your <a href="https://github.com/settings/security" target="_blank" rel="noreferrer">GitHub security settings</a>.</p>
          <button className="btn" onClick={signOut}>Sign out</button>
        </div>
        <div className="card reveal">
          <h3>Connections</h3>
          {connections.map(([n, d, on]) => (
            <div key={n} className="rowline"><div><b>{n}</b><small>{d}</small></div><Badge tone={on ? 'green' : 'gray'}>{on ? 'Connected' : 'Not connected'}</Badge></div>
          ))}
        </div>
      </div>
    </>
  )
}
