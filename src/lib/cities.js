// US cities and towns with their population, from GeoNames (geonames.org, CC BY 4.0). Loaded only when a page needs it.
import { slugify } from './siteGenerator.js'

let ready
const shape = (raw) => Object.fromEntries(Object.entries(raw).map(([state, rows]) => [state, rows.map(([city, people, lat, lng]) => ({ city, state, people, lat, lng }))]))
// Node needs to be told the file is JSON; the browser build does not.
export const loadCities = (read = () => import('./usCities.json')) => (ready ||= read().then((file) => shape(file.default || file)))

const rad = Math.PI / 180
export function miles(a, b) {
  const x = Math.sin((b.lat - a.lat) * rad / 2) ** 2 + Math.cos(a.lat * rad) * Math.cos(b.lat * rad) * Math.sin((b.lng - a.lng) * rad / 2) ** 2
  return 7918 * Math.asin(Math.sqrt(x))
}

export const findCity = (all, city, state) => all[String(state).toUpperCase()]?.find((item) => slugify(item.city) === slugify(city))

const NEAR = 35
// Towns around a city in the same state, biggest first. Looks further out only when there are too few close by.
export function nearby(all, { city, state }, count = 14, reach = [NEAR, 60, 100]) {
  const home = findCity(all, city, state)
  if (!home) return []
  const others = all[home.state].filter((item) => item !== home).map((item) => ({ ...item, miles: Math.round(miles(home, item)) }))
  const found = []
  for (const limit of reach) {
    for (const item of others) if (found.length < count && item.miles <= limit && !found.includes(item)) found.push(item)
  }
  return found
}

// The people a site could reach: the city itself plus every town of 30,000 or more close by.
export function areaOf(all, home) {
  const near = all[home.state].filter((item) => item !== home && miles(home, item) <= NEAR)
  const big = [home, ...near].filter((item) => item.people >= 30_000)
  return { towns: near.length, over30: big.length, over50: big.filter((item) => item.people >= 50_000).length, people: big.reduce((sum, item) => sum + item.people, 0) }
}
