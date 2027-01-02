import { lazy, Suspense } from 'react'
import { Navigate, Route, Routes } from 'react-router-dom'
import { AuthProvider, useAuth } from './lib/auth'
import { DataProvider } from './lib/data'
import CheckIn from './pages/CheckIn'
import { ResearchProvider } from './lib/researchRunner'
import Layout from './components/Layout'
import { GoogleDriveConnectionProvider } from './components/GoogleDriveConnection'
import Login from './pages/Login'
import Dashboard from './pages/Dashboard'
import Calls from './pages/Calls'
import Leads from './pages/Leads'
import Websites from './pages/Websites'
import WebsiteDashboard from './pages/WebsiteDashboard'
import Listings from './pages/Listings'
import Rankings from './pages/Rankings'
import Numbers from './pages/Numbers'
import NumberPage from './pages/NumberPage'
import BuyNumber from './pages/BuyNumber'
import Calculator from './pages/Calculator'
import Campaigns from './pages/Campaigns'
import Clients from './pages/Clients'
import Outreach from './pages/Outreach'
import Billing from './pages/Billing'
import Partners from './pages/Partners'
import PartnerPage from './pages/PartnerPage'
import Assistants from './pages/Assistants'
import Settings from './pages/Settings'

const WebsiteBuilder = lazy(() => import('./pages/WebsiteBuilder'))
const CampaignResearch = lazy(() => import('./pages/CampaignResearch'))
const SiteEditor = lazy(() => import('./pages/SiteEditor'))

function Gate() {
  const { user, ready } = useAuth()
  if (!ready) return <div className="boot">Loading…</div>
  if (!user) return <Login />
  return (
    <DataProvider>
      <ResearchProvider>
      <GoogleDriveConnectionProvider>
      <Routes>
        <Route element={<Layout />}>
          <Route index element={<Dashboard />} />
          <Route path="calls" element={<Calls />} />
          <Route path="leads" element={<Leads />} />
          <Route path="websites" element={<Websites />} />
          <Route path="websites/new" element={<Suspense fallback={<p className="muted">Opening Website Builder…</p>}><WebsiteBuilder /></Suspense>} />
          <Route path="websites/:siteId/edit" element={<Suspense fallback={<p className="muted">Opening your website…</p>}><SiteEditor /></Suspense>} />
          <Route path="websites/:siteId" element={<WebsiteDashboard />} />
          <Route path="listings" element={<Listings />} />
          <Route path="rankings" element={<Rankings />} />
          <Route path="numbers" element={<Numbers />} />
          <Route path="numbers/:number" element={<NumberPage />} />
          <Route path="buy" element={<BuyNumber />} />
          <Route path="calculator" element={<Calculator />} />
          <Route path="campaigns" element={<Campaigns />} />
          <Route path="campaigns/:nicheId" element={<Suspense fallback={<p className="muted">Opening research…</p>}><CampaignResearch /></Suspense>} />
          <Route path="clients" element={<Clients />} />
          <Route path="outreach" element={<Outreach />} />
          <Route path="billing" element={<Billing />} />
          <Route path="partners" element={<Partners />} />
          <Route path="partners/:id" element={<PartnerPage />} />
          <Route path="assistants" element={<Assistants />} />
          <Route path="settings" element={<Settings />} />
          <Route path="*" element={<Navigate to="/" replace />} />
        </Route>
      </Routes>
      </GoogleDriveConnectionProvider>
      </ResearchProvider>
    </DataProvider>
  )
}

export default function App() {
  // Partners open this page from their own link, so it has no sign-in and loads none of HQ's data.
  if (window.location.pathname.startsWith('/checkin/')) return <CheckIn />
  return (
    <AuthProvider>
      <Gate />
    </AuthProvider>
  )
}
