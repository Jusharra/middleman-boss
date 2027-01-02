// Receives quote requests from websites HQ published and adds them to Clients as new leads. Anyone can send here, so it only ever adds.
import { create } from '../lib/airtable.js'
import { draftRows } from '../lib/siteStore.js'
import { webAddress } from '../../src/lib/url.js'

export const config = { path: '/api/quote', method: 'POST', rateLimit: { windowLimit: 10, windowSize: 60, aggregateBy: ['ip', 'domain'] } }

const line = (value, max) => String(value ?? '').replace(/\s+/g, ' ').trim().slice(0, max)
const page = (title, text, status) => new Response(`<!doctype html><html lang="en"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><meta name="robots" content="noindex"><title>${title}</title><body style="font:17px/1.5 system-ui,sans-serif;max-width:32rem;margin:15vh auto;padding:0 20px"><h1 style="font-size:1.6rem">${title}</h1><p>${text}</p></body></html>`, { status, headers: { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' } })

export default async (req) => {
  if (req.method !== 'POST') return page('Nothing here', 'Go back to the website and use its quote form.', 405)
  if (Number(req.headers.get('content-length')) > 20_000) return page('That was too long', 'Go back, shorten your message and send it again.', 413)
  const form = await req.formData().catch(() => null)
  if (!form) return page('That did not go through', 'Go back and send the form again.', 400)
  const field = (name, max) => line(typeof form.get(name) === 'string' ? form.get(name) : '', max)
  try {
    const id = field('site', 120)
    const site = (await draftRows()).find((row) => row.fields['Draft ID'] === id && row.fields.Status === 'Live')?.fields
    const home = webAddress(site?.Website)
    if (!home) return page('This form is not in use', 'Please call the business instead.', 404)
    const done = Response.redirect(`${home}/thank-you/`, 303)
    // A hidden box that people never see. Only robots fill it in.
    if (field('website', 10)) return done
    const [name, phone, service, city] = [field('name', 100), field('phone', 40), field('service', 120), field('city', 100)]
    const digits = phone.replace(/\D/g, '')
    if (!name || digits.length < 10 || digits.length > 15) return page('Check your phone number', 'Go back, add your name and a phone number with the area code, and send it again.', 400)
    const request = String(form.get('request') ?? '').trim().slice(0, 1500)
    await create('Opportunities', [{
      Opportunity: `${name} - ${service || 'Quote request'}`, Pipeline: 'Customer Leads', Stage: 'New Lead', 'Contact Name': name, 'Contact Phone': phone,
      ...(service && { Service: service }),
      Notes: `${city ? `City: ${city}\n` : ''}Quote request from ${line(site['Site Name'], 90)}, page ${field('page', 200) || '/'}\n\n${request}`,
    }])
    return done
  } catch (error) {
    console.error('quote failed', error.message)
    return page('We could not save your request', 'Please go back and try again in a minute, or call us.', 502)
  }
}
