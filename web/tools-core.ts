const utf8 = new TextEncoder()

export function base64(text: string, decode = false, url = false) {
  if (decode) {
    const bytes = atob(text.replace(/-/g, '+').replace(/_/g, '/'))
    return new TextDecoder('utf-8', { fatal: true, ignoreBOM: true })
      .decode(Uint8Array.from(bytes, c => c.charCodeAt(0)))
  }
  const bytes = utf8.encode(text)
  let binary = ''
  for (let i = 0; i < bytes.length; i += 8192) {
    binary += String.fromCharCode(...bytes.subarray(i, i + 8192))
  }
  const encoded = btoa(binary)
  return url ? encoded.replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '') : encoded
}

export function jwt(text: string) {
  const parts = text.trim().split('.')
  if (parts.length !== 3 || parts.some(p => /[^a-zA-Z0-9_-]/.test(p))) throw new Error()
  function object(part: string): Record<string, unknown> {
    const value = JSON.parse(base64(part, true))
    if (!value || Array.isArray(value) || typeof value !== 'object') throw new Error()
    return value
  }
  return { header: object(parts[0]), payload: object(parts[1]) }
}

export async function digest(data: string | File, algorithm: string) {
  const bytes = typeof data === 'string' ? utf8.encode(data) : await data.arrayBuffer()
  const hash = new Uint8Array(await crypto.subtle.digest(algorithm, bytes))
  return Array.from(hash, b => b.toString(16).padStart(2, '0')).join('')
}

export const alphabets = ['abcdefghijklmnopqrstuvwxyz', 'ABCDEFGHIJKLMNOPQRSTUVWXYZ',
  '0123456789', '!@#$%^&*()-_=+[]{};:,.?/|~']

export function password(length: number, groups: string[]) {
  const chars = groups.join('')
  if (!Number.isInteger(length) || length < Math.max(4, groups.length) || length > 256 ||
      !chars || chars.length > 256 || groups.some(g => !g)) throw new RangeError()
  // Reject the incomplete final bucket and passwords missing a selected character class.
  const limit = 256 - 256 % chars.length
  const bytes = new Uint8Array(length * 2)
  for (;;) {
    let result = ''
    while (result.length < length) {
      for (const n of crypto.getRandomValues(bytes)) {
        if (n < limit) result += chars[n % chars.length]
        if (result.length === length) break
      }
    }
    if (groups.every(group => [...group].some(c => result.includes(c)))) return result
  }
}

export function statistics(text: string) {
  let words = 0, characters = 0, visible = 0
  for (const word of new Intl.Segmenter(undefined, { granularity: 'word' }).segment(text)) {
    if (word.isWordLike) words++
  }
  for (const { segment } of new Intl.Segmenter().segment(text)) {
    characters++
    if (/\S/u.test(segment)) visible++
  }
  return { words, characters, visible, lines: text ? text.split(/\r\n?|\n/).length : 0, bytes: utf8.encode(text).length }
}

export function lines(text: string, mode: 'unique' | 'asc' | 'desc', locale: string,
                      insensitive: boolean, trim: boolean, skipEmpty: boolean) {
  let rows = text.split(/\r\n?|\n/)
  if (trim) rows = rows.map(row => row.trim())
  if (skipEmpty) rows = rows.filter(row => row.trim())
  if (mode === 'unique') {
    const seen = new Set<string>()
    rows = rows.filter(row => {
      const key = insensitive ? row.toLocaleLowerCase(locale) : row
      if (seen.has(key)) return false
      seen.add(key)
      return true
    })
  } else {
    const collator = new Intl.Collator(locale, { numeric: true, sensitivity: insensitive ? 'accent' : 'variant' })
    rows.sort((a, b) => collator.compare(a, b) * (mode === 'desc' ? -1 : 1))
  }
  return rows.join('\n')
}

export const units: Record<string, Record<string, number>> = {
  length: { m: 1, km: 1000, cm: .01, mm: .001, 'µm': 1e-6, mi: 1609.344, yd: .9144, ft: .3048, in: .0254, nmi: 1852 },
  mass: { kg: 1, g: .001, mg: 1e-6, t: 1000, lb: .45359237, oz: .028349523125 },
  temperature: { '°C': 1, '°F': 5 / 9, K: 1 },
  speed: { 'km/h': 1 / 3.6, 'm/s': 1, mph: .44704, kn: 1852 / 3600 },
  area: { 'm²': 1, 'km²': 1e6, 'cm²': .0001, ha: 1e4, 'ft²': .09290304, acre: 4046.8564224 },
  volume: { L: 1, mL: .001, 'm³': 1000, 'cm³': .001, 'gal (US)': 3.785411784, 'gal (UK)': 4.54609 },
  time: { s: 1, min: 60, h: 3600, d: 86400, wk: 604800, ms: .001, 'µs': 1e-6, ns: 1e-9 },
  data: { B: 1, bit: 1 / 8, kB: 1e3, MB: 1e6, GB: 1e9, TB: 1e12, KiB: 1024, MiB: 1024 ** 2, GiB: 1024 ** 3, TiB: 1024 ** 4 },
}

export function convert(value: number, group: string, from: string, to: string) {
  const factors = units[group]
  const offset = (u: string) => u === '°F' ? 32 : u === 'K' ? 273.15 : 0
  const result = (value - offset(from)) * factors[from] / factors[to] + offset(to)
  return Number(result.toPrecision(13))
}

export function unixDate(value: string, milliseconds: boolean) {
  if (!/^[+-]?\d+(\.\d{1,3})?$/.test(value.trim())) return null
  const date = new Date(milliseconds ? Number(value) : Math.round(Number(value) * 1000))
  return Number.isNaN(date.valueOf()) ? null : date
}

export function localDate(date: Date) {
  const local = new Date(date.getTime() - date.getTimezoneOffset() * 60000)
  return local.getUTCFullYear() > 0 && local.getUTCFullYear() <= 9999 ? local.toISOString().slice(0, -1) : ''
}

export function color(input: string) {
  const text = input.trim().toLowerCase()
  const hex = text.match(/^#?([a-f0-9]{3}|[a-f0-9]{6})$/)
  const rgb = text.match(/^rgb\(\s*(\d+)[,\s]+(\d+)[,\s]+(\d+)\s*\)$/)
  const hsl = text.match(/^hsl\(\s*(-?[\d.]+)(?:deg)?[,\s]+([\d.]+)%[,\s]+([\d.]+)%\s*\)$/)
  let channels: number[]
  if (hex) {
    const digits = hex[1].length === 3 ? hex[1].replace(/./g, c => c + c) : hex[1]
    channels = [0, 2, 4].map(i => parseInt(digits.slice(i, i + 2), 16))
  } else if (rgb) {
    channels = rgb.slice(1).map(Number)
    if (channels.some(c => c > 255)) return null
  } else if (hsl) {
    const [h, s, l] = hsl.slice(1).map(Number)
    if (![h, s, l].every(Number.isFinite) || s > 100 || l > 100) return null
    const a = s / 100 * Math.min(l, 100 - l)
    channels = [0, 8, 4].map(n => {
      const k = (n + (h % 360 + 360) / 30) % 12
      return Math.round(255 * (l - a * Math.max(-1, Math.min(k - 3, 9 - k, 1))) / 100)
    })
  } else return null
  const [r, g, b] = channels.map(c => c / 255)
  const hi = Math.max(r, g, b), lo = Math.min(r, g, b), d = hi - lo, l = (hi + lo) / 2
  const s = d === 0 ? 0 : d / (1 - Math.abs(2 * l - 1))
  const h = d === 0 ? 0 : hi === r ? (g - b) / d : hi === g ? (b - r) / d + 2 : (r - g) / d + 4
  const round = (n: number) => Number(n.toFixed(2))
  return {
    hex: '#' + channels.map(c => c.toString(16).padStart(2, '0')).join('').toUpperCase(),
    rgb: `rgb(${channels.join(', ')})`,
    hsl: `hsl(${round((h * 60 + 360) % 360)}, ${round(100 * s)}%, ${round(100 * l)}%)`,
  }
}

function ipv4(value: string) {
  const octets = value.split('.')
  if (octets.length !== 4 || octets.some(o => !/^(?:0|[1-9]\d{0,2})$/.test(o) || +o > 255)) throw new Error()
  return octets.reduce((n, octet) => (n << 8n) | BigInt(octet), 0n)
}

function ipv6(value: string) {
  if (value.includes('.')) {
    const at = value.lastIndexOf(':') + 1
    const ip = ipv4(value.slice(at))
    value = value.slice(0, at) + (ip >> 16n).toString(16) + ':' + (ip & 65535n).toString(16)
  }
  const halves = value.split('::')
  const left = halves[0] ? halves[0].split(':') : []
  const right = halves[1] ? halves[1].split(':') : []
  const missing = 8 - left.length - right.length
  if (halves.length > 2 || (halves.length === 2 ? missing < 1 : missing !== 0)) throw new Error()
  const groups = [...left, ...Array<string>(missing).fill('0'), ...right]
  if (groups.some(g => !/^[0-9a-f]{1,4}$/i.test(g))) throw new Error()
  return groups.reduce((n, g) => (n << 16n) | BigInt('0x' + g), 0n)
}

export function subnet(input: string) {
  const [address, prefix, ...extra] = input.trim().split('/')
  const v6 = address.includes(':')
  const bits = v6 ? 128 : 32
  if (extra.length || !/^\d{1,3}$/.test(prefix) || +prefix > bits) throw new Error()
  const ip = v6 ? ipv6(address) : ipv4(address)
  const count = 1n << BigInt(bits - +prefix)
  const mask = (1n << BigInt(bits)) - count
  const network = ip & mask, end = network + count - 1n
  const reserved = !v6 && +prefix < 31 ? 1n : 0n
  function format(n: bigint) {
    if (!v6) return [24n, 16n, 8n, 0n].map(shift => (n >> shift) & 255n).join('.')
    const blocks = Array.from({ length: 8 }, (_, i) => ((n >> BigInt(112 - 16 * i)) & 65535n).toString(16))
    let best = -1, length = 1
    for (let i = 0; i < 8; i++) {
      let j = i
      while (blocks[j] === '0') j++
      if (j - i > length) { best = i; length = j - i }
    }
    return best < 0 ? blocks.join(':') : blocks.slice(0, best).join(':') + '::' + blocks.slice(best + length).join(':')
  }
  return {
    network: `${format(network)}/${+prefix}`, mask: format(mask), broadcast: reserved ? format(end) : null,
    first: format(network + reserved), last: format(end - reserved),
    total: String(count), usable: String(count - reserved * 2n),
  }
}
