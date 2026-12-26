// CSV helpers shared by Reports and Import / Export.

export type CsvValue = string | number | null | undefined | boolean

function csvCell(value: CsvValue): string {
  if (value === null || value === undefined) return ''
  const text = typeof value === 'boolean' ? (value ? 'yes' : 'no') : String(value)
  if (/[",\r\n]/.test(text) || /^\s|\s$/.test(text)) {
    return `"${text.replaceAll('"', '""')}"`
  }
  return text
}

export function toCSV(headers: string[], rows: CsvValue[][]): string {
  const lines = [headers.map(csvCell).join(','), ...rows.map((row) => row.map(csvCell).join(','))]
  return `${lines.join('\r\n')}\r\n`
}

/** Trigger a browser download for a text file. */
export function downloadText(filename: string, text: string, mime = 'text/plain;charset=utf-8'): void {
  const blob = new Blob([text], { type: mime })
  const url = URL.createObjectURL(blob)
  const link = document.createElement('a')
  link.href = url
  link.download = filename
  link.rel = 'noopener'
  document.body.appendChild(link)
  link.click()
  link.remove()
  window.setTimeout(() => URL.revokeObjectURL(url), 1500)
}

/** Download CSV with a UTF-8 BOM so Excel opens Indian names and the ₹ sign correctly. */
export function downloadCSV(filename: string, headers: string[], rows: CsvValue[][]): void {
  downloadText(filename, `\uFEFF${toCSV(headers, rows)}`, 'text/csv;charset=utf-8')
}

/** Parse a CSV document into rows of strings. Handles quotes, commas and newlines inside cells. */
export function parseCSV(input: string): string[][] {
  const text = input.replace(/^\uFEFF/, '')
  const rows: string[][] = []
  let row: string[] = []
  let cell = ''
  let inQuotes = false
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i]
    if (inQuotes) {
      if (ch === '"') {
        if (text[i + 1] === '"') {
          cell += '"'
          i += 1
        } else {
          inQuotes = false
        }
      } else {
        cell += ch
      }
      continue
    }
    if (ch === '"') {
      inQuotes = true
    } else if (ch === ',') {
      row.push(cell)
      cell = ''
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1
      row.push(cell)
      cell = ''
      if (row.some((value) => value.trim() !== '')) rows.push(row.map((value) => value.trim()))
      row = []
    } else {
      cell += ch
    }
  }
  row.push(cell)
  if (row.some((value) => value.trim() !== '')) rows.push(row.map((value) => value.trim()))
  return rows
}

export function todayStamp(): string {
  const d = new Date()
  const pad = (n: number) => String(n).padStart(2, '0')
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`
}
