import Pipeline from '../components/Pipeline'
import LeadTotals from '../components/LeadTotals'
import { LEAD_SIDE } from '../lib/partners'

// Leads are businesses that could become partners. Customers live on the Clients page; only their totals show here.
export default function Leads() {
  return <Pipeline title="Leads" sub="potential partners" stages={LEAD_SIDE} tabs={<LeadTotals />} empty="No potential partners yet. Add a business you want to work with, or import a list." />
}
