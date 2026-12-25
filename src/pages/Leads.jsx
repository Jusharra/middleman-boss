import { useSearchParams } from 'react-router-dom'
import Pipeline from '../components/Pipeline'
import { Tabs } from '../components/ui'
import { LEAD_SIDE } from '../lib/partners'
import CustomerLeads from './CustomerLeads'

const TABS = [['partners', 'Potential partners'], ['customers', 'Customer leads']]

// Two kinds of leads: businesses that could become partners, and customers who need a job done.
export default function Leads() {
  const [params, setParams] = useSearchParams()
  const show = params.get('show') === 'customers' ? 'customers' : 'partners'
  const tabs = <Tabs value={show} onChange={(s) => setParams(s === 'customers' ? { show: s } : {})} options={TABS} />
  if (show === 'customers') return <CustomerLeads tabs={tabs} />
  return <Pipeline title="Leads" sub="potential partners" stages={LEAD_SIDE} tabs={tabs} empty="No potential partners yet. Add a business you want to work with, or import a list." />
}
