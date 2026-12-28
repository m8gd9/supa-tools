// Keep both compilation and execution off the UI thread, including the first match.
self.onmessage = ({ data }: MessageEvent<{ input: string; pattern: string; flags: string }>) => {
  try {
    const { input, pattern, flags } = data
    const expression = new RegExp(pattern, flags)
    const matches = expression.global ? input.matchAll(expression) : [expression.exec(input)]
    const rows: string[] = []
    let limited = false, size = 0
    for (const match of matches) {
      if (!match) break
      if (rows.length === 500 || size > 200_000) { limited = true; break }
      const parts = match.slice(0, 33).map(s => s == null ? null : s.length > 512 ? s.slice(0, 512) + '…' : s)
      const row = `[${match.index}…${Number(match.index) + match[0].length}]  ${JSON.stringify(parts)}`
      size += row.length
      rows.push(row)
    }
    self.postMessage({ rows, limited })
  } catch (e) {
    self.postMessage({ error: String(e) })
  }
}
