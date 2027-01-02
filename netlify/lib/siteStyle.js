// The colors a website uses, wherever they are written: style sheets, style blocks, or the site's own code.
const isCss = (file) => /\.(?:css|scss|less)$/i.test(file)
const isHtml = (file) => /\.html?$/i.test(file)
const two = (n) => Math.round(n).toString(16).padStart(2, '0')
const toHex = (r, g, b) => `#${two(r)}${two(g)}${two(b)}`
export const isColor = (value) => /^#[0-9a-f]{6}$/.test(value || '')

function fromHsl(h, s, l) {
  const a = s / 100 * Math.min(l / 100, 1 - l / 100)
  const part = (n) => { const k = (n + h / 30) % 12; return (l / 100 - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) * 255 }
  return toHex(part(0), part(8), part(4))
}
function toHsl(hex) {
  const [r, g, b] = [1, 3, 5].map((at) => parseInt(hex.slice(at, at + 2), 16) / 255)
  const [max, min] = [Math.max(r, g, b), Math.min(r, g, b)]
  const d = max - min
  const l = (max + min) / 2
  const h = !d ? 0 : max === r ? ((g - b) / d + 6) % 6 : max === g ? (b - r) / d + 2 : (r - g) / d + 4
  const round = (n) => Math.round(n * 10) / 10
  return [round(h * 60), round(d ? d / (1 - Math.abs(2 * l - 1)) * 100 : 0), round(l * 100)]
}

const N = '\\s*(-?[\\d.]+)'
const HEX = /(?<![&\w])#([0-9a-f]{6})(?![\w-])/gi
const SHORT = /(?<![&\w])#([0-9a-f]{3})(?![\w-])/gi
const RGB = new RegExp(`(\\brgba?\\()${N}(\\s*[,\\s]\\s*)([\\d.]+)(\\s*[,\\s]\\s*)([\\d.]+)(?=\\s*[,/)])`, 'gi')
const HSL = new RegExp(`(\\bhsla?\\()${N}(?:deg)?(\\s*[,\\s]\\s*)([\\d.]+)%(\\s*[,\\s]\\s*)([\\d.]+)%`, 'gi')
// Some sites save a color as bare numbers: --primary: 222 47% 11%
const BARE = new RegExp(`(--[\\w-]+\\s*:)${N}(\\s+)([\\d.]+)%(\\s+)([\\d.]+)%(?=\\s*[;}])`, 'gi')

// In a style sheet, #abcdef before a { is the name of a part of the page, not a color.
const isSelector = (text, end) => /^[^{};]*\{/.test(text.slice(end, end + 500))

// Calls `swap` with each color as #rrggbb, and writes its answer back in the form the color had.
function recolor(source, css, swap) {
  const hsl = (all, lead, h, a, s, b, l) => { const to = swap(fromHsl(+h, +s, +l)); if (!to) return all; const [x, y, z] = toHsl(to); return `${lead}${/:$/.test(lead) ? ' ' : ''}${x}${a}${y}%${b}${z}%` }
  let out = source.replace(HEX, (all, digits, at) => (/(?:href|to|id|xlink:href)=["']$/i.test(source.slice(Math.max(0, at - 14), at)) || (css && isSelector(source, at + all.length)) ? all : swap(`#${digits.toLowerCase()}`) || all))
    .replace(RGB, (all, lead, r, a, g, b, blue) => { const to = swap(toHex(+r, +g, +blue)); return to ? `${lead}${parseInt(to.slice(1, 3), 16)}${a}${parseInt(to.slice(3, 5), 16)}${b}${parseInt(to.slice(5, 7), 16)}` : all })
    .replace(HSL, hsl)
  if (css) out = out.replace(SHORT, (all, digits, at, text) => isSelector(text, at + all.length) ? all : swap(`#${[...digits.toLowerCase()].map((d) => d + d).join('')}`) || all).replace(BARE, hsl)
  return out
}
const each = (file, source, swap) => isCss(file) ? recolor(source, true, swap)
  : isHtml(file) ? source.split(/(<style\b[^>]*>[\s\S]*?<\/style>)/i).map((part) => recolor(part, /^<style\b/i.test(part), swap)).join('') : recolor(source, false, swap)

const name = (text) => text.replace(/^--(?:color-|clr-)?/, '').replace(/[-_]/g, ' ').replace(/^./, (letter) => letter.toUpperCase())

// The colors used the most, with the site's own name for each when it has one.
export function findColors(files) {
  const counts = new Map()
  const names = new Map()
  for (const [file, source] of Object.entries(files)) {
    each(file, source, (hex) => { counts.set(hex, (counts.get(hex) || 0) + 1) })
    if (isCss(file) || isHtml(file)) for (const [, variable, value] of source.matchAll(/(--[\w-]+)\s*:\s*([^;}<]{3,60})(?=[;}])/g)) {
      recolor(`${variable}: ${value};`, true, (hex) => { if (!names.has(hex)) names.set(hex, name(variable)) })
    }
  }
  return [...counts].sort((a, b) => Number(names.has(b[0])) - Number(names.has(a[0])) || b[1] - a[1]).slice(0, 14).map(([hex, count]) => ({ hex, count, name: names.get(hex) || '' }))
}

// All changes happen in one pass, so swapping two colors with each other works.
export function replaceColors(files, colors) {
  const wanted = new Map(colors.map(({ from, to }) => [from, to]))
  const changed = {}
  const found = new Set()
  for (const [file, source] of Object.entries(files)) {
    const next = each(file, source, (hex) => { const to = wanted.get(hex); if (to) found.add(hex); return to })
    if (next !== source) changed[file] = next
  }
  for (const { from } of colors) if (!found.has(from)) throw new Error(`HQ could not find the color ${from} on this site. Reload the editor.`)
  return changed
}
