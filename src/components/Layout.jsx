import { useEffect, useRef, useState } from 'react'
import { local } from '../lib/store'
import { NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import gsap from 'gsap'
import { LayoutDashboard, PhoneCall, UserPlus, Globe, Phone, PhoneOutgoing, Target, Users, Handshake, Bot, Settings as Gear, Bell, Menu, Compass, Calculator, Mail, MapPin, TrendingUp, Receipt } from 'lucide-react'
import { useAuth } from '../lib/auth'
import { useData } from '../lib/data'
import { websiteSnapshot } from '../data/websiteSnapshot'
import { useResearch } from '../lib/researchRunner'
import { findAll } from '../lib/search'
import { Tour } from './ui'

const nav = [
  { group: 'Overview', items: [['/', 'Dashboard', LayoutDashboard], ['/calls', 'Calls', PhoneCall], ['/leads', 'Leads', UserPlus], ['/websites', 'Websites', Globe], ['/listings', 'Google Listings', MapPin], ['/rankings', 'Rankings', TrendingUp]] },
  { group: 'Phone Numbers', items: [['/numbers', 'Active Numbers', Phone], ['/buy', 'Buy a Number', PhoneOutgoing]] },
  { group: 'Manage', items: [['/campaigns', 'Campaigns', Target], ['/clients', 'Clients', Users], ['/partners', 'Partners', Handshake], ['/billing', 'Billing', Receipt], ['/outreach', 'Outreach', Mail], ['/calculator', 'Lead Value', Calculator], ['/assistants', 'Assistants', Bot]] },
]

const tourSteps = [
  { target: 'sidebar', title: 'Your command center', text: 'Overview shows your calls, leads and sites. Phone Numbers is where CallFire lives. Manage holds campaigns, clients, partners and assistants.' },
  { target: 'search', title: 'Search', text: 'Find any call, lead, partner or website from one box.' },
  { target: 'bell', title: 'Alerts', text: 'Free trials ending, free calls used up, new clients, overdue invoices and finished niche research show up here.' },
  { target: 'avatar', title: 'Your profile', text: 'See who is signed in, open settings, or sign out.' },
]

// 3D tilt that follows the pointer on any .tilt or .click card
const calm = () => matchMedia('(prefers-reduced-motion: reduce), (hover: none)').matches
const tilt = (e) => {
  const c = e.target.closest('.tilt, .card.click')
  if (!c || calm()) return
  const b = c.getBoundingClientRect()
  gsap.to(c, { rotateY: ((e.clientX - b.left) / b.width - 0.5) * 10, rotateX: -((e.clientY - b.top) / b.height - 0.5) * 10, transformPerspective: 800, duration: 0.3 })
}
const untilt = (e) => {
  const c = e.target.closest('.tilt, .card.click')
  if (c && !c.contains(e.relatedTarget)) gsap.to(c, { rotateX: 0, rotateY: 0, duration: 0.5 })
}

export default function Layout() {
  const { user, signOut, demoMode } = useAuth()
  const data = useData()
  const { live, error } = data
  const { notices } = useResearch()
  const notifications = [...notices, ...data.notifications]
  const loc = useLocation()
  const nav2 = useNavigate()
  const main = useRef(null)
  const [bell, setBell] = useState(false)
  const [menu, setMenu] = useState(false)
  const [tour, setTour] = useState(false)
  const [q, setQ] = useState('')
  const [side, setSide] = useState(false)
  const hits = findAll(data, q)
  const go = (to) => {
    setQ('')
    nav2(to)
  }

  useEffect(() => {
    setBell(false)
    setMenu(false)
    setSide(false)
    const els = main.current?.querySelectorAll('.reveal')
    if (els?.length && !matchMedia('(prefers-reduced-motion: reduce)').matches) gsap.fromTo(els, { y: 22, opacity: 0 }, { y: 0, opacity: 1, duration: 0.55, stagger: 0.06, ease: 'power3.out', clearProps: 'all' })
    window.scrollTo(0, 0)
  }, [loc.pathname, loc.search])

  useEffect(() => {
    if (import.meta.env.MODE !== 'preview' && !local.get('tour-seen')) {
      const t = setTimeout(() => setTour(true), 900)
      return () => clearTimeout(t)
    }
  }, [])
  const closeTour = () => {
    local.set('tour-seen', '1')
    setTour(false)
  }

  return (
    <div className="shell">
      {side && <div className="scrim" onClick={() => setSide(false)} />}
      <aside className={`sidebar ${side ? 'open' : ''}`} data-tour="sidebar">
        <div className="brand">
          <div className="crest">M</div>
          <div>
            <b>Middleman Mafia</b>
            <small>HQ</small>
          </div>
        </div>
        {nav.map((g) => (
          <div key={g.group} className="navgroup">
            <small>{g.group}</small>
            {g.items.map(([to, label, Icon]) => (
              <NavLink key={to} to={to} end={to === '/'} className={({ isActive }) => 'navlink' + (isActive ? ' active' : '')}>
                <Icon size={17} className="ico" />
                {label}
              </NavLink>
            ))}
          </div>
        ))}
        <div className="grow" />
        <NavLink to="/settings" className={({ isActive }) => 'navlink' + (isActive ? ' active' : '')}>
          <Gear size={17} className="ico" />Settings
        </NavLink>
        {!live && <div className="demo">{import.meta.env.MODE === 'preview' ? (websiteSnapshot ? 'Local preview · HQ snapshot' : 'Local preview · Sample data') : <>Sample data. {demoMode ? 'Set up GitHub login and Airtable' : 'Connect Airtable'} to see your own.</>}</div>}
      </aside>

      <div className="content">
        <header className="topbar">
          <button className="iconbtn burger" aria-label="Open menu" onClick={() => setSide(true)}><Menu size={18} /></button>
          <div className="searchwrap">
            <input
              data-tour="search"
              className="search"
              aria-label="Search everything"
              placeholder="Search everything"
              value={q}
              onChange={(e) => setQ(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && hits[0]) go(hits[0].to)
                if (e.key === 'Escape') setQ('')
              }}
            />
            {q.trim().length > 1 && (
              <div className="popmenu results">
                {hits.length ? hits.map((h) => (
                  <button key={h.type + h.id} onClick={() => go(h.to)}><small>{h.type}</small>{h.label}<em>{h.sub}</em></button>
                )) : <p className="muted">Nothing found for "{q}".</p>}
              </div>
            )}
          </div>
          <div className="grow" />
          <button className="btn ghost guide" aria-label="Site guide" onClick={() => setTour(true)}><Compass size={16} /><span>Site guide</span></button>
          <div className="pop">
            <button data-tour="bell" className="iconbtn" onClick={() => { setBell(!bell); setMenu(false) }} aria-label="Notifications">
              <Bell size={17} />{!!notifications.length && <i className="dot" />}
            </button>
            {bell && (
              <div className="popmenu notifs">
                <h4>Notifications</h4>
                {!notifications.length && <p className="muted">Nothing needs you right now.</p>}
                {notifications.map((n) => (
                  <div key={n.id} className={`notif ${n.to ? 'click' : ''}`} {...(n.to && { role: 'button', tabIndex: 0, onClick: () => { setBell(false); go(n.to) }, onKeyDown: (e) => { if (e.key === 'Enter') { setBell(false); go(n.to) } } })}>
                    <i className={`pip ${n.tone}`} />
                    <div>
                      <b>{n.title}</b>
                      <p>{n.body}</p>
                      <small>{n.time}</small>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
          <div className="pop">
            <button data-tour="avatar" className="avatar" onClick={() => { setMenu(!menu); setBell(false) }}>
              {(user?.login || 'J')[0].toUpperCase()}
            </button>
            {menu && (
              <div className="popmenu">
                <div className="who">{user?.login}</div>
                <button onClick={() => nav2('/settings')}>Profile settings</button>
                <button onClick={signOut}>Sign out</button>
              </div>
            )}
          </div>
        </header>
        {error && <div className="err stale">{error}. You may be looking at older data. <button className="link" onClick={data.load}>Try again</button></div>}
        <main ref={main} onPointerMove={tilt} onPointerOut={untilt}>
            <Outlet key={loc.pathname === '/websites' || loc.pathname === '/websites/new' ? loc.pathname : loc.pathname + loc.search} />
        </main>
      </div>
      <Tour steps={tourSteps} open={tour} onClose={closeTour} />
    </div>
  )
}
