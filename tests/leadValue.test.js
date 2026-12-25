import test from 'node:test'
import assert from 'node:assert/strict'
import { leadValue, newService } from '../src/lib/leadValue.js'

const heater = { name: 'Water heater repair', value: '$1,000', share: '60', margin: '40', close: '50' }
const sewer = { name: '', value: '2000', share: '40', margin: '50', close: '25' }
const near = (a, b) => assert.ok(Math.abs(a - b) < 1e-9, `${a} is not ${b}`)

test('10 leads over two services, commission on the job price', () => {
  // Heater: 6 leads, 3 jobs, $3,000 sales, $1,200 profit. Sewer: 4 leads, 1 job, $2,000 sales, $1,000 profit.
  const r = leadValue({ leads: '10', commission: '10', base: 'sale', services: [heater, sewer, newService()] })
  assert.deepEqual(r.rows.map((x) => x.name), ['Water heater repair', 'Service 2'])
  near(r.total.jobs, 4)
  near(r.total.sales, 5000)
  near(r.total.profit, 2200)
  near(r.total.fee, 500)
  near(r.total.left, 1700)
  near(r.perLead, 50)
  near(r.worth, 220)
})

test('commission on profit, and a commission bigger than the margin', () => {
  near(leadValue({ leads: 10, commission: 10, base: 'profit', services: [heater, sewer] }).total.fee, 220)
  assert.ok(leadValue({ leads: 10, commission: 60, base: 'sale', services: [heater] }).total.left < 0)
  assert.equal(leadValue({ leads: 10, commission: 60, base: 'sale', services: [heater] }).unused, 40)
})

test('missing or impossible numbers are named, not guessed', () => {
  assert.deepEqual(leadValue({ leads: '', commission: '', base: 'sale', services: [newService()] }).problems, ['Enter the number of leads.', 'Commission must be from 0 to 100.', 'Fill in at least one service.'])
  assert.match(leadValue({ leads: 5, commission: 10, base: 'sale', services: [{ ...heater, close: '' }] }).problems.join(), /Water heater repair: close percentage/)
  assert.match(leadValue({ leads: 5, commission: 10, base: 'sale', services: [heater, { ...sewer, share: '50' }] }).problems.join(), /add up to 110%/)
  assert.ok(leadValue({ leads: 'ten', commission: 101, base: 'sale', services: [heater] }).problems.length === 2)
})
