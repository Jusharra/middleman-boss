// Adds a city to a site that keeps its cities in one list (data/cities.json, src/data/cities.ts and so on).
// The new city is a copy of the site's fullest city with every value replaced, so its pages come out of the site's own template.
import { parseSource, quoteFor, tidy } from './siteSource.js'

const LIST = /(?:^|\/)cities\.(?:json|js|mjs|cjs|ts)$/i
const NAME = /^(?:name|cityName|city)$/
const keyOf = (item) => item.key && (item.key.name ?? item.key.value)

function leavesOf(node, shift, path = [], found = []) {
  const add = (type, value) => found.push({ id: path.join('.'), type, value, start: node.start - shift, end: node.end - shift })
  if (node?.type === 'ObjectExpression') node.properties.forEach((item) => leavesOf(item.value, shift, [...path, keyOf(item)], found))
  else if (node?.type === 'ArrayExpression') node.elements.forEach((item, index) => leavesOf(item, shift, [...path, index], found))
  else if (node?.type === 'StringLiteral') add('text', node.value)
  else if (node?.type === 'NumericLiteral') add('number', String(node.value))
  else if (node?.type === 'UnaryExpression' && node.argument.type === 'NumericLiteral') add('number', `-${node.argument.value}`)
  else if (node?.type === 'BooleanLiteral') add('yes', node.value)
  return found
}

function listIn(file, source) {
  const { tree, shift } = parseSource(file, source)
  let best = null
  const visit = (node) => {
    if (!node || typeof node !== 'object') return
    if (Array.isArray(node)) return node.forEach(visit)
    if (node.type === 'ArrayExpression' && node.elements.length && node.elements.every((item) => item?.type === 'ObjectExpression'
      && item.properties.some((part) => keyOf(part) === 'slug') && item.properties.some((part) => NAME.test(keyOf(part))))) { best ||= node; return }
    for (const key of Object.keys(node)) if (!/^(?:loc|extra|comments|errors)$/.test(key)) visit(node[key])
  }
  visit(tree.program)
  return best && best.elements.map((node) => {
    const leaves = leavesOf(node, shift)
    const value = (test) => leaves.find((leaf) => test.test(leaf.id))?.value || ''
    return { slug: value(/^slug$/), name: value(NAME), start: node.start - shift, end: node.end - shift, leaves }
  })
}

// What each value is for. 'write' needs local copy, 'keep' stays as it is, the rest comes from the form.
function roleOf({ id, type, value }) {
  const key = id.split('.').filter((part) => !/^\d+$/.test(part)).at(-1)
  if (key === 'slug' && !id.includes('.')) return 'slug'
  if (NAME.test(key) && !id.includes('.')) return 'name'
  if (/^(?:state|stateAbbr|st)$/.test(key) && /^[A-Z]{2}$/.test(value)) return 'state'
  if (key === 'stateCode') return 'stateCode'
  if (/phone/i.test(key) || /^\+1\d{10}$/.test(value)) return /^\+/.test(value) ? 'tel' : 'phone'
  if (key === 'live') return 'live'
  if (key === 'template') return 'template'
  if (type === 'yes') return 'confirm'
  if (/^(?:lat|lng|lon|latitude|longitude)$/i.test(key)) return 'write'
  if (type === 'number' || !value || /^[a-z\d]+(?:-[a-z\d]+)+$|^(?:https?:|\/)/.test(value)) return 'keep'
  return 'write'
}

const isTemplate = (city) => city.leaves.some((leaf) => leaf.id === 'template' && leaf.value === true)

export function findCities(files) {
  for (const file of Object.keys(files).filter((name) => LIST.test(name))) {
    let list
    try { list = listIn(file, files[file]) } catch { continue }
    if (!list?.length) continue
    const size = (city) => city.leaves.reduce((sum, leaf) => sum + String(leaf.value).length, 0)
    const model = list.reduce((best, city) => size(city) > size(best) ? city : best)
    return {
      file,
      preview: /"preview"\s*:\s*"(\/[\w/-]+)"/.exec(files[file])?.[1] || '',
      // A site with no city yet keeps one template, which visitors never see linked.
      cities: list.filter((city) => !isTemplate(city)).map(({ slug, name, start, end }) => ({ slug, name, start, end })),
      model: { slug: model.slug, name: model.name, phone: model.leaves.find((leaf) => roleOf(leaf) === 'phone')?.value || '', state: model.leaves.find((leaf) => roleOf(leaf) === 'state')?.value || '' },
      // `start` matches the editable text of the same words on the model city's pages.
      fields: model.leaves.map((leaf) => ({ id: leaf.id, type: leaf.type, value: leaf.value, start: leaf.start + 1, role: roleOf(leaf) })),
    }
  }
  return null
}

export const slugOf = (name) => name.normalize('NFKD').replace(/[\u0300-\u036f]/g, '').toLowerCase().replace(/[^a-z\d]+/g, '-').replace(/^-|-$/g, '')

// city: { name, state, phone, values: { [field id]: text }, confirmed: [field ids] }
export function addCity(source, file, city) {
  const list = listIn(file, source)
  const found = list && findCities({ [file]: source })
  if (!found) throw new Error('HQ could not find this site\'s list of cities.')
  const name = tidy(city.name)
  const state = String(city.state || '').trim().toUpperCase()
  const digits = String(city.phone || '').replace(/\D/g, '').replace(/^1(?=\d{10}$)/, '')
  if (!slugOf(name) || !/^[A-Z]{2}$/.test(state)) throw new Error('Enter a city and two-letter state.')
  if (found.model.phone && !/^\d{10}$/.test(digits)) throw new Error(`Enter a 10-digit phone number for ${name}.`)
  const model = list.find((item) => item.slug === found.model.slug)
  const slug = /-[a-z]{2}$/.test(model.slug) ? `${slugOf(name)}-${state.toLowerCase()}` : slugOf(name)
  if (list.some((item) => item.slug === slug)) throw new Error(`${name} is already on this site.`)
  const ready = {
    slug, name, state, stateCode: `US-${state}`, tel: `+1${digits}`,
    phone: `(${digits.slice(0, 3)}) ${digits.slice(3, 6)}-${digits.slice(6)}`,
  }
  let block = source.slice(model.start, model.end)
  for (const leaf of [...model.leaves].reverse()) {
    const role = roleOf(leaf)
    if (role === 'keep') continue
    let next
    if (role === 'live') next = 'true'
    else if (role === 'template') next = 'false'
    else if (role === 'confirm') next = String((city.confirmed || []).includes(leaf.id))
    else if (leaf.type === 'number') {
      next = String(city.values?.[leaf.id] ?? '').trim()
      if (!/^-?\d{1,3}(?:\.\d+)?$/.test(next) || Math.abs(next) > 180) throw new Error(`Enter a number for ${leaf.id}.`)
    } else {
      const text = ready[role] ?? tidy(city.values?.[leaf.id])
      if (!text) throw new Error(`${name} still has empty text.`)
      if (role === 'write' && leaf.value.length > 24 && text === tidy(leaf.value)) throw new Error(`${name} still has ${model.name}'s words in it.`)
      const quote = source[leaf.start]
      next = quote + quoteFor(text, quote) + quote
    }
    block = block.slice(0, leaf.start - model.start) + next + block.slice(leaf.end - model.start)
  }
  const last = list.at(-1)
  const indent = source.slice(0, last.start).match(/[ \t]*$/)[0]
  const after = `${source.slice(0, last.end)},\n${indent}${block}${source.slice(last.end)}`
  const check = listIn(file, after)
  if (check?.length !== list.length + 1 || check.at(-1).slug !== slug || check.at(-1).leaves.length !== model.leaves.length) throw new Error('HQ could not safely add this city, so nothing was saved.')
  return after
}
