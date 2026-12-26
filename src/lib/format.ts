// Formatting, date and phone helpers. All dates that represent a calendar day
// travel as "YYYY-MM-DD" strings in local time to avoid UTC off-by-one bugs.

const pad2 = (n: number) => String(n).padStart(2, '0')

export function toISODate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}-${pad2(date.getDate())}`
}

export function todayISO(): string {
  return toISODate(new Date())
}

export function parseISODate(iso: string): Date {
  const [y, m, d] = iso.slice(0, 10).split('-').map(Number)
  return new Date(y, (m || 1) - 1, d || 1)
}

export function addDays(iso: string, days: number): string {
  const date = parseISODate(iso)
  date.setDate(date.getDate() + days)
  return toISODate(date)
}

/** Whole calendar days from `fromIso` to `toIso` (positive when `toIso` is later). */
export function diffDays(fromIso: string, toIso: string): number {
  const a = parseISODate(fromIso)
  const b = parseISODate(toIso)
  const utcA = Date.UTC(a.getFullYear(), a.getMonth(), a.getDate())
  const utcB = Date.UTC(b.getFullYear(), b.getMonth(), b.getDate())
  return Math.round((utcB - utcA) / 86_400_000)
}

const dateFmt = new Intl.DateTimeFormat('en-IN', { day: '2-digit', month: 'short', year: 'numeric' })
const dateShortFmt = new Intl.DateTimeFormat('en-IN', { day: 'numeric', month: 'short' })
const monthYearFmt = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' })
const timeFmt = new Intl.DateTimeFormat('en-IN', { hour: 'numeric', minute: '2-digit', hour12: true })

export function fmtDate(iso: string | null | undefined): string {
  if (!iso) return '—'
  return dateFmt.format(parseISODate(iso))
}

export function fmtDateShort(iso: string | null | undefined): string {
  if (!iso) return '—'
  return dateShortFmt.format(parseISODate(iso))
}

export function monthLabel(date: Date): string {
  return monthYearFmt.format(date)
}

export function monthKeyOfDate(date: Date): string {
  return `${date.getFullYear()}-${pad2(date.getMonth() + 1)}`
}

export function monthKey(iso: string): string {
  return iso.slice(0, 7)
}

export function monthLabelFromKey(key: string): string {
  return monthYearFmt.format(parseISODate(`${key}-01`))
}

export function shortMonthFromKey(key: string): string {
  const d = parseISODate(`${key}-01`)
  return new Intl.DateTimeFormat('en-IN', { month: 'short' }).format(d)
}

export function addMonthsToKey(key: string, delta: number): string {
  const [y, m] = key.split('-').map(Number)
  const d = new Date(y, m - 1 + delta, 1)
  return monthKeyOfDate(d)
}

export function fmtTime(timestamp: string): string {
  return timeFmt.format(new Date(timestamp))
}

export function fmtDateTime(timestamp: string): string {
  const d = new Date(timestamp)
  return `${dateShortFmt.format(d)}, ${timeFmt.format(d)}`
}

export function localDateOf(timestamp: string): string {
  return toISODate(new Date(timestamp))
}

// ---------------------------------------------------------------------------
// Money
// ---------------------------------------------------------------------------

const inrWhole = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  maximumFractionDigits: 0,
})
const inrPaise = new Intl.NumberFormat('en-IN', {
  style: 'currency',
  currency: 'INR',
  minimumFractionDigits: 2,
  maximumFractionDigits: 2,
})
const plainWhole = new Intl.NumberFormat('en-IN', { maximumFractionDigits: 0 })
const plainPaise = new Intl.NumberFormat('en-IN', { minimumFractionDigits: 2, maximumFractionDigits: 2 })

export function inr(amount: number): string {
  const value = Number.isFinite(amount) ? amount : 0
  return Number.isInteger(value) ? inrWhole.format(value) : inrPaise.format(value)
}

export function inrPlain(amount: number): string {
  const value = Number.isFinite(amount) ? amount : 0
  return Number.isInteger(value) ? plainWhole.format(value) : plainPaise.format(value)
}

const ONES = [
  '', 'One', 'Two', 'Three', 'Four', 'Five', 'Six', 'Seven', 'Eight', 'Nine', 'Ten',
  'Eleven', 'Twelve', 'Thirteen', 'Fourteen', 'Fifteen', 'Sixteen', 'Seventeen', 'Eighteen', 'Nineteen',
]
const TENS = ['', '', 'Twenty', 'Thirty', 'Forty', 'Fifty', 'Sixty', 'Seventy', 'Eighty', 'Ninety']

function twoDigits(n: number): string {
  if (n < 20) return ONES[n]
  const t = Math.floor(n / 10)
  const o = n % 10
  return o ? `${TENS[t]} ${ONES[o]}` : TENS[t]
}

function belowThousand(n: number): string {
  const parts: string[] = []
  const hundred = Math.floor(n / 100)
  const rest = n % 100
  if (hundred) parts.push(`${ONES[hundred]} Hundred`)
  if (rest) parts.push(twoDigits(rest))
  return parts.join(' ')
}

function indianWords(n: number): string {
  if (n === 0) return 'Zero'
  const parts: string[] = []
  const crore = Math.floor(n / 10_000_000)
  const lakh = Math.floor((n % 10_000_000) / 100_000)
  const thousand = Math.floor((n % 100_000) / 1000)
  const rest = n % 1000
  if (crore) parts.push(`${indianWords(crore)} Crore`)
  if (lakh) parts.push(`${twoDigits(lakh)} Lakh`)
  if (thousand) parts.push(`${twoDigits(thousand)} Thousand`)
  if (rest) parts.push(belowThousand(rest))
  return parts.join(' ')
}

/** Indian numbering system: "Rupees One Lakh Twenty Thousand Only". */
export function numberToWordsIndian(amount: number): string {
  const rupees = Math.floor(Math.abs(amount) + 0.004)
  if (rupees === 0) return 'Zero Rupees Only'
  return `Rupees ${indianWords(rupees)} Only`
}

// ---------------------------------------------------------------------------
// Phones, links and avatars
// ---------------------------------------------------------------------------

/** Digits-only normaliser for Indian numbers: "+91 98640 12345" -> "9864012345". */
export function normalizePhone(raw: string): string | null {
  let digits = raw.replace(/\D/g, '')
  if (digits.length === 13 && digits.startsWith('091')) digits = digits.slice(3)
  if (digits.length === 12 && digits.startsWith('91')) digits = digits.slice(2)
  if (digits.length === 11 && digits.startsWith('0')) digits = digits.slice(1)
  if (digits.length < 10 || digits.length > 15) return null
  return digits
}

export function formatPhone(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  if (digits.length === 10) return `+91 ${digits.slice(0, 5)} ${digits.slice(5)}`
  if (digits.length === 12 && digits.startsWith('91')) return `+91 ${digits.slice(2, 7)} ${digits.slice(7)}`
  return `+${digits}`
}

export function waNumber(phone: string): string {
  const digits = phone.replace(/\D/g, '')
  if (digits.length === 10) return `91${digits}`
  if (digits.length === 11 && digits.startsWith('0')) return `91${digits.slice(1)}`
  return digits
}

export function waLink(phone: string, text: string): string {
  return `https://wa.me/${waNumber(phone)}?text=${encodeURIComponent(text)}`
}

export function telLink(phone: string): string {
  return `tel:+${waNumber(phone)}`
}

export function validEmail(value: string): boolean {
  return /^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(value.trim())
}

export function initials(name: string): string {
  const words = name.trim().split(/\s+/).filter(Boolean)
  if (words.length === 0) return '?'
  if (words.length === 1) return words[0].slice(0, 2).toUpperCase()
  return (words[0][0] + words[words.length - 1][0]).toUpperCase()
}

export function avatarTone(name: string): number {
  let sum = 0
  for (let i = 0; i < name.length; i += 1) sum += name.charCodeAt(i)
  return sum % 5
}

export function clamp(value: number, min: number, max: number): number {
  return Math.min(max, Math.max(min, value))
}

export function toNumber(value: unknown): number {
  if (typeof value === 'number') return Number.isFinite(value) ? value : 0
  if (typeof value === 'string' && value.trim() !== '') {
    const parsed = Number(value)
    return Number.isFinite(parsed) ? parsed : 0
  }
  return 0
}

export function nullableNumber(value: unknown): number | null {
  if (value === null || value === undefined || value === '') return null
  const parsed = typeof value === 'number' ? value : Number(value)
  return Number.isFinite(parsed) ? parsed : null
}

export function buildUpiUri(options: {
  pa: string
  pn: string
  amount?: number | null
  note?: string | null
}): string {
  const params = new URLSearchParams()
  params.set('pa', options.pa.trim())
  params.set('pn', (options.pn || 'Kaustav Fitness').trim())
  if (options.amount && options.amount > 0) params.set('am', options.amount.toFixed(2))
  params.set('cu', 'INR')
  if (options.note && options.note.trim()) params.set('tn', options.note.trim().slice(0, 50))
  return `upi://pay?${params.toString()}`
}

export function receiptNoFor(payments: { paid_on: string; receipt_no: string | null }[], paidOn: string): string {
  const stamp = paidOn.replace(/-/g, '')
  const used = payments
    .filter((p) => p.paid_on === paidOn && p.receipt_no)
    .map((p) => {
      const match = /-(\d+)$/.exec(p.receipt_no || '')
      return match ? Number(match[1]) : 0
    })
  const next = Math.max(0, ...used) + 1
  return `KF-${stamp}-${String(next).padStart(3, '0')}`
}

export function pluralize(count: number, singular: string, plural?: string): string {
  return count === 1 ? singular : (plural ?? `${singular}s`)
}
