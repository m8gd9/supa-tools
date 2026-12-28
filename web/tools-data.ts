// Validate first, then change only whitespace. Large integers and duplicate keys survive formatting.
export function formatJson(input: string, indent: number) {
  JSON.parse(input)
  let depth = 0, added = 0
  function newline() {
    if (!indent) return ''
    added += depth * indent
    if (depth > 256 || added > 8_000_000) throw new RangeError()
    return '\n' + ' '.repeat(depth * indent)
  }
  return input.replace(/"(?:[^"\\]|\\.)*"|\{\s*\}|\[\s*\]|\s+|[{}[\],:]/g, token => {
    switch (token[0]) {
      case '"': return token
      case '{':
      case '[':
        if (token.length > 1) return token[0] + token.slice(-1)
        depth++
        return token + newline()
      case '}':
      case ']':
        depth--
        return newline() + token
      case ',': return ',' + newline()
      case ':': return indent ? ': ' : ':'
      default: return ''
    }
  })
}

export async function formatYaml(input: string, indent: number) {
  const { parseAllDocuments } = await import('yaml')
  const docs = parseAllDocuments(input, { intAsBigInt: true })
  if (!docs.length) return input
  return docs.map(doc => {
    if (doc.errors.length) throw doc.errors[0]
    return doc.toString({ indent, lineWidth: 0 })
  }).join('')
}

export async function formatXml(input: string, indent: number) {
  const { default: format } = await import('xml-formatter')
  const xml = new DOMParser().parseFromString(input, 'application/xml')
  const error = xml.querySelector('parsererror')
  if (error?.namespaceURI?.includes('parsererror') || error?.namespaceURI === 'http://www.w3.org/1999/xhtml') {
    throw new Error(error.textContent?.slice(0, 300))
  }
  return format(input, {
    strictMode: true, collapseContent: true, indentation: ' '.repeat(indent), lineSeparator: indent ? '\n' : '',
  })
}

export async function csvJson(input: string, toCsv: boolean, delimiter = '', header = true) {
  const { default: papa } = await import('papaparse')
  if (toCsv) {
    const data: unknown = JSON.parse(input)
    if (!Array.isArray(data)) throw new Error()
    if (!data.length) return ''
    const arrays = Array.isArray(data[0])
    const fields = new Set<string>()
    for (const row of data) {
      if (!row || typeof row !== 'object' || Array.isArray(row) !== arrays ||
          Object.values(row).some(v => v !== null && typeof v === 'object')) throw new Error()
      if (!arrays) for (const key of Object.keys(row)) fields.add(key)
    }
    return papa.unparse(data, {
      delimiter: delimiter || ',', header, columns: arrays ? undefined : [...fields], newline: '\n',
    })
  }
  const { data, errors } = papa.parse<string[]>(input, { delimiter, skipEmptyLines: true })
  const error = errors.find(e => e.code !== 'UndetectableDelimiter')
  if (error) throw new Error(error.message)
  if (!header || !data.length) return JSON.stringify(data, null, 2)
  const [names, ...rows] = data
  if (new Set(names).size !== names.length || rows.some(row => row.length !== names.length)) throw new Error()
  return JSON.stringify(rows.map(row => Object.fromEntries(names.map((name, i) => [name, row[i]]))), null, 2)
}

export async function cron(expression: string, locale: string) {
  const { default: parser } = await import('cronstrue/i18n.js')
  return parser.toString(expression.trim(), { locale, use24HourTimeFormat: true, throwExceptionOnParseError: true })
}

export type Change = { value: string; added?: boolean; removed?: boolean }

export async function compare(before: string, after: string, words: boolean): Promise<Change[]> {
  const diff = await import('diff')
  const options = { timeout: 600, maxEditLength: 4000 }
  const result = words ? diff.diffWordsWithSpace(before, after, options) : diff.diffLines(before, after, options)
  if (!result) throw new RangeError()
  return result
}

export async function qr(input: string, width: number, level: 'L' | 'M' | 'Q' | 'H') {
  const { default: qrCode } = await import('qrcode')
  return qrCode.toDataURL(input, { width, margin: 4, errorCorrectionLevel: level })
}

export function regex(input: string, pattern: string, flags: string, signal: AbortSignal) {
  return new Promise<{ rows: string[]; limited: boolean }>((resolve, reject) => {
    const worker = new Worker(new URL('./tools-regex-worker.ts', import.meta.url), { type: 'module' })
    const timer = setTimeout(() => { dispose(); reject(new RangeError()) }, 1000)
    const abort = () => { dispose(); reject(signal.reason) }
    function dispose() {
      worker.terminate()
      clearTimeout(timer)
      signal.removeEventListener('abort', abort)
    }
    signal.addEventListener('abort', abort, { once: true })
    worker.onmessage = ({ data }) => {
      dispose()
      if (data.error) reject(new Error(data.error))
      else resolve(data)
    }
    worker.onerror = () => { dispose(); reject(new Error()) }
    worker.postMessage({ input, pattern, flags })
  })
}
