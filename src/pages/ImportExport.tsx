import { useMemo, useRef, useState } from 'react'
import { useData } from '../data/DataContext'
import { useLanguage } from '../i18n'
import { Icon } from '../components/Icon'
import { useToast } from '../components/Toast'
import { Alert, Badge, EmptyState, PageHead, SectionCard } from '../components/ui'
import { addDays, normalizePhone, todayISO, validEmail } from '../lib/format'
import { downloadCSV, downloadText, parseCSV, todayStamp } from '../lib/csv'
import { errorMessage } from '../lib/store/store'
import type { Gender, MemberInput } from '../lib/types'

const TEMPLATE_HEADERS = [
  'full_name',
  'phone',
  'email',
  'plan',
  'plan_amount',
  'plan_days',
  'plan_start',
  'join_date',
  'gender',
  'status',
  'address',
  'notes',
]

const TEMPLATE_EXAMPLE = [
  'Rituraj Gogoi',
  '9864012345',
  'rituraj@example.com',
  'Monthly',
  '',
  '',
  '',
  '',
  'male',
  'active',
  'Chapakhowa, Sadiya',
  'Prefers evening sessions',
]

interface ParsedRow {
  line: number
  name: string
  phone: string
  plan: string
  joined: string
  status: 'Ready' | 'Skipped'
  message: string
  input: MemberInput | null
}

function headerKey(value: string): string {
  return value.trim().toLowerCase().replace(/[\s_-]+/g, ' ')
}

const ALIASES: Record<string, string[]> = {
  full_name: ['full name', 'name', 'member', 'member name', 'fullname'],
  phone: ['phone', 'mobile', 'phone whatsapp', 'whatsapp', 'phone number', 'contact'],
  email: ['email', 'e mail', 'mail'],
  plan: ['plan', 'plan name', 'membership plan', 'membership'],
  plan_amount: ['plan amount', 'amount', 'fee', 'plan fee', 'price'],
  plan_days: ['plan days', 'duration days', 'days', 'duration'],
  plan_start: ['plan start', 'start date', 'plan start date'],
  join_date: ['join date', 'joined', 'joined on', 'joining date'],
  gender: ['gender'],
  status: ['status', 'membership status'],
  address: ['address'],
  notes: ['notes', 'note', 'remarks'],
}

function pick(row: Record<string, string>, field: keyof typeof ALIASES): string {
  for (const alias of ALIASES[field]) {
    const value = row[alias]
    if (value !== undefined && value !== '') return value.trim()
  }
  return ''
}

/** ISO date or DD/MM/YYYY or DD-MM-YYYY -> YYYY-MM-DD, else null. */
function parseDateLoose(raw: string): string | null {
  const value = raw.trim()
  if (!value) return null
  let match = /^(\d{4})-(\d{1,2})-(\d{1,2})$/.exec(value)
  if (match) {
    const [, y, m, d] = match
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  }
  match = /^(\d{1,2})[/\-.](\d{1,2})[/\-.](\d{4})$/.exec(value)
  if (match) {
    const [, d, m, y] = match
    return `${y}-${m.padStart(2, '0')}-${d.padStart(2, '0')}`
  }
  const parsed = new Date(value)
  if (!Number.isNaN(parsed.getTime())) {
    const pad = (n: number) => String(n).padStart(2, '0')
    return `${parsed.getFullYear()}-${pad(parsed.getMonth() + 1)}-${pad(parsed.getDate())}`
  }
  return null
}

export default function ImportExport() {
  const { data, addMember } = useData()
  const { t } = useLanguage()
  const { toast } = useToast()
  const fileRef = useRef<HTMLInputElement | null>(null)

  const [preview, setPreview] = useState<{ fileName: string; rows: ParsedRow[] } | null>(null)
  const [parseError, setParseError] = useState<string | null>(null)
  const [importing, setImporting] = useState(false)
  const [result, setResult] = useState<{ added: number; skipped: number } | null>(null)

  const memberMap = useMemo(() => new Map(data.members.map((m) => [m.id, m])), [data.members])

  const parseFile = (text: string, fileName: string, headerRow?: string[]) => {
    setResult(null)
    const matrix = parseCSV(text)
    if (matrix.length === 0) {
      setPreview(null)
      setParseError('That file looks empty. Download the template and try again.')
      return
    }
    const headers = (headerRow ?? matrix[0]).map(headerKey)
    const body = headerRow ? matrix : matrix.slice(1)
    const known = new Set(Object.values(ALIASES).flat())
    const hasName = headers.some((h) => ALIASES.full_name.includes(h))
    if (!hasName) {
      setPreview(null)
      setParseError(
        `No name column found. The first row should be a header with at least "full_name" and "phone". Found: ${headers.filter(Boolean).join(', ') || 'nothing'}`,
      )
      return
    }
    void known
    const today = todayISO()
    const rows: ParsedRow[] = body.map((cells, index) => {
      const record: Record<string, string> = {}
      headers.forEach((h, i) => {
        if (h) record[h] = (cells[i] ?? '').trim()
      })
      const name = pick(record, 'full_name')
      const rawPhone = pick(record, 'phone')
      const email = pick(record, 'email')
      const planRaw = pick(record, 'plan')
      const amountRaw = pick(record, 'plan_amount')
      const daysRaw = pick(record, 'plan_days')
      const startRaw = pick(record, 'plan_start')
      const joinedRaw = pick(record, 'join_date')
      const genderRaw = pick(record, 'gender').toLowerCase()
      const statusRaw = pick(record, 'status').toLowerCase()
      const address = pick(record, 'address')
      const notes = pick(record, 'notes')

      const fail = (message: string): ParsedRow => ({
        line: index + 2,
        name: name || '(no name)',
        phone: rawPhone,
        plan: planRaw,
        joined: joinedRaw,
        status: 'Skipped',
        message,
        input: null,
      })

      if (name.length < 2) return fail('Name is missing or too short.')
      const phone = normalizePhone(rawPhone)
      if (!phone) return fail('Phone number is missing or invalid.')
      if (email && !validEmail(email)) return fail('Email address looks invalid.')

      const joinDate = joinedRaw ? parseDateLoose(joinedRaw) : today
      if (joinDate === null) return fail(`Could not read join date "${joinedRaw}". Use YYYY-MM-DD.`)

      const amount = amountRaw ? Number(amountRaw.replace(/[^\d.]/g, '')) : NaN
      const days = daysRaw ? Math.round(Number(daysRaw.replace(/[^\d]/g, ''))) : NaN
      if (amountRaw && (!Number.isFinite(amount) || amount < 0)) return fail(`Plan amount "${amountRaw}" is not a number.`)
      if (daysRaw && (!Number.isFinite(days) || days < 1)) return fail(`Plan days "${daysRaw}" is not a valid duration.`)

      let planId: number | null = null
      let planName: string | null = null
      let planAmount = 0
      let planDays: number | null = null

      if (planRaw) {
        const matched = data.plans.find((p) => p.name.toLowerCase() === planRaw.toLowerCase())
        if (matched) {
          planId = matched.id
          planName = matched.name
          planAmount = Number.isFinite(amount) ? amount : matched.price
          planDays = Number.isFinite(days) ? days : matched.duration_days
        } else {
          planName = planRaw
          planAmount = Number.isFinite(amount) ? amount : 0
          planDays = Number.isFinite(days) ? days : 30
        }
      }

      let planStart: string | null = null
      if (planName) {
        planStart = startRaw ? parseDateLoose(startRaw) : joinDate
        if (planStart === null) return fail(`Could not read plan start date "${startRaw}". Use YYYY-MM-DD.`)
      }
      const planEnd = planName && planStart && planDays ? addDays(planStart, planDays - 1) : null

      let gender: Gender | null = null
      if (genderRaw) {
        if (genderRaw.startsWith('f')) gender = 'female'
        else if (genderRaw.startsWith('m')) gender = 'male'
        else if (genderRaw.startsWith('o')) gender = 'other'
        else if (genderRaw !== 'not specified' && genderRaw !== '-') return fail(`Gender "${genderRaw}" should be female, male, other or blank.`)
      }
      const status: 'active' | 'inactive' = statusRaw.startsWith('inact') ? 'inactive' : 'active'

      const input: MemberInput = {
        full_name: name.slice(0, 80),
        phone,
        email: email || null,
        gender,
        address: address || null,
        emergency_contact: null,
        notes: notes || null,
        join_date: joinDate,
        plan_id: planId,
        plan_name: planName,
        plan_amount: planAmount,
        plan_duration_days: planDays,
        plan_start: planStart,
        plan_end: planEnd,
        status,
      }
      return {
        line: index + 2,
        name: input.full_name,
        phone,
        plan: planName || '—',
        joined: joinDate,
        status: 'Ready',
        message: planName ? `${planName} · ${planAmount > 0 ? `₹${planAmount}` : 'no fee'}` : 'No plan',
        input,
      }
    })
    setParseError(null)
    setPreview({ fileName, rows })
  }

  const onFile = async (file: File | undefined) => {
    if (!file) return
    if (file.size > 2_000_000) {
      setParseError('That file is larger than 2 MB. Split it into smaller files.')
      return
    }
    try {
      const text = await file.text()
      parseFile(text, file.name)
    } catch {
      setParseError("Couldn't read that file. Save it as CSV and try again.")
    }
    if (fileRef.current) fileRef.current.value = ''
  }

  const readyRows = preview ? preview.rows.filter((r) => r.status === 'Ready' && r.input) : []
  const skippedRows = preview ? preview.rows.filter((r) => r.status === 'Skipped') : []

  const runImport = async () => {
    if (readyRows.length === 0) return
    setImporting(true)
    setResult(null)
    let added = 0
    let failed = 0
    const failedLines: string[] = []
    for (const row of readyRows) {
      if (!row.input) continue
      try {
        await addMember(row.input)
        added += 1
      } catch (e) {
        failed += 1
        failedLines.push(`Line ${row.line} (${row.name}): ${errorMessage(e)}`)
      }
    }
    setImporting(false)
    setResult({ added, skipped: failed })
    toast(added > 0 ? `${added} ${added === 1 ? 'member' : 'members'} imported` : 'No members were imported', added > 0 ? 'success' : 'error')
    if (failedLines.length === 0) {
      setPreview(null)
    } else {
      setPreview((prev) =>
        prev
          ? { ...prev, rows: prev.rows.filter((r) => r.status === 'Skipped') }
          : prev,
      )
    }
  }

  const exportJson = () => {
    const payload = {
      app: 'Kaustav Fitness',
      version: 1,
      exported_at: new Date().toISOString(),
      data,
    }
    downloadText(
      `kaustav-fitness-backup-${todayStamp()}.json`,
      JSON.stringify(payload, null, 2),
      'application/json;charset=utf-8',
    )
    toast('Full backup downloaded')
  }

  const exports: { id: string; label: string; desc: string; count: number; run: () => void }[] = [
    {
      id: 'members',
      label: 'Members',
      desc: 'Profiles, contacts, plans and status',
      count: data.members.length,
      run: () => {
        downloadCSV(
          `kaustav-fitness-members-${todayStamp()}.csv`,
          ['ID', 'Full Name', 'Phone', 'Email', 'Gender', 'Address', 'Emergency Contact', 'Plan', 'Plan Amount', 'Plan Days', 'Plan Start', 'Plan End', 'Join Date', 'Status', 'Notes'],
          data.members.map((m) => [
            m.id, m.full_name, m.phone, m.email ?? '', m.gender ?? '', m.address ?? '', m.emergency_contact ?? '',
            m.plan_name ?? '', m.plan_amount, m.plan_duration_days ?? '', m.plan_start ?? '', m.plan_end ?? '',
            m.join_date, m.status, m.notes ?? '',
          ]),
        )
        toast('Members CSV downloaded')
      },
    },
    {
      id: 'payments',
      label: 'Payments',
      desc: 'Receipts with method and plan period',
      count: data.payments.length,
      run: () => {
        downloadCSV(
          `kaustav-fitness-payments-${todayStamp()}.csv`,
          ['Receipt No', 'Paid On', 'Member', 'Phone', 'Amount', 'Method', 'Period Start', 'Period End', 'Note'],
          data.payments
            .slice()
            .sort((a, b) => a.paid_on.localeCompare(b.paid_on) || a.id - b.id)
            .map((p) => {
              const m = memberMap.get(p.member_id)
              return [p.receipt_no ?? '', p.paid_on, m?.full_name ?? 'Removed member', m?.phone ?? '', p.amount, p.method, p.period_start ?? '', p.period_end ?? '', p.note ?? '']
            }),
        )
        toast('Payments CSV downloaded')
      },
    },
    {
      id: 'checkins',
      label: 'Check-ins',
      desc: 'Attendance log with source and time',
      count: data.checkins.filter((c) => !c.pending).length,
      run: () => {
        downloadCSV(
          `kaustav-fitness-checkins-${todayStamp()}.csv`,
          ['Member', 'Phone', 'Checked In At', 'Source'],
          data.checkins
            .filter((c) => !c.pending)
            .slice()
            .sort((a, b) => new Date(b.checked_in_at).getTime() - new Date(a.checked_in_at).getTime())
            .map((c) => {
              const m = memberMap.get(c.member_id)
              return [m?.full_name ?? 'Removed member', m?.phone ?? '', c.checked_in_at, c.source]
            }),
        )
        toast('Check-ins CSV downloaded')
      },
    },
    {
      id: 'enquiries',
      label: 'Enquiries',
      desc: 'Leads, status and follow-up dates',
      count: data.enquiries.length,
      run: () => {
        downloadCSV(
          `kaustav-fitness-enquiries-${todayStamp()}.csv`,
          ['Name', 'Phone', 'Interest', 'Preferred Time', 'Status', 'Follow Up On', 'Message', 'Created At'],
          data.enquiries
            .slice()
            .sort((a, b) => b.created_at.localeCompare(a.created_at))
            .map((e) => [e.name, e.phone, e.interest, e.preferred_time, e.status, e.follow_up_on ?? '', e.message ?? '', e.created_at]),
        )
        toast('Enquiries CSV downloaded')
      },
    },
    {
      id: 'expenses',
      label: 'Expenses',
      desc: 'Category, amount, date and note',
      count: data.expenses.length,
      run: () => {
        downloadCSV(
          `kaustav-fitness-expenses-${todayStamp()}.csv`,
          ['Date', 'Category', 'Amount', 'Note'],
          data.expenses
            .slice()
            .sort((a, b) => a.spent_on.localeCompare(b.spent_on) || a.id - b.id)
            .map((e) => [e.spent_on, e.category, e.amount, e.note ?? '']),
        )
        toast('Expenses CSV downloaded')
      },
    },
  ]

  const totalRecords =
    data.members.length + data.payments.length + data.expenses.length + data.enquiries.length + data.checkins.length

  return (
    <div className="page">
      <PageHead
        eyebrow="Data"
        title={t('Import / Export')}
        subtitle="Back up your khata, export CSVs for your accountant, and bring member lists in from a spreadsheet."
      />

      <div className="two-col two-col-even">
        <SectionCard icon="download" title="Backup & export" subtitle={`${totalRecords} records in this gym`}>
          <div className="backup-box">
            <div>
              <strong>Full backup (JSON)</strong>
              <p className="muted small">Every member, payment, check-in, plan, expense and fitness record in one file. Keep it safe.</p>
            </div>
            <button type="button" className="btn btn-primary" onClick={exportJson}>
              <Icon name="download" size={16} />
              Download backup
            </button>
          </div>
          <ul className="export-list">
            {exports.map((item) => (
              <li key={item.id}>
                <div>
                  <div className="row-title">{item.label}</div>
                  <div className="row-sub">
                    {item.desc} · {item.count} {item.count === 1 ? 'row' : 'rows'}
                  </div>
                </div>
                <button type="button" className="btn btn-ghost btn-sm" onClick={item.run}>
                  <Icon name="download" size={14} />
                  CSV
                </button>
              </li>
            ))}
          </ul>
          <p className="hint">
            CSVs open cleanly in Excel and Google Sheets. Receipt numbers, plan periods and Indian date formats are included.
          </p>
        </SectionCard>

        <SectionCard icon="upload" title="Import members from CSV" subtitle="Bulk-add members from a spreadsheet">
          {result ? (
            <Alert tone={result.added > 0 ? 'success' : 'warn'}>
              Imported <strong>{result.added}</strong> {result.added === 1 ? 'member' : 'members'}.
              {result.skipped > 0 ? ` ${result.skipped} could not be saved and are listed below.` : ' All rows were added successfully.'}
            </Alert>
          ) : null}
          {parseError ? (
            <Alert tone="error">
              {parseError}
            </Alert>
          ) : null}

          <div className="import-actions">
            <input
              ref={fileRef}
              id="import-file"
              type="file"
              accept=".csv,text/csv"
              className="sr-only"
              onChange={(e) => void onFile(e.target.files?.[0])}
            />
            <button type="button" className="btn btn-primary" onClick={() => fileRef.current?.click()} disabled={importing}>
              <Icon name="upload" size={16} />
              Choose CSV file
            </button>
            <button
              type="button"
              className="btn btn-ghost"
              onClick={() => {
                downloadCSV(`kaustav-fitness-member-import-template.csv`, TEMPLATE_HEADERS, [TEMPLATE_EXAMPLE])
                toast('Import template downloaded')
              }}
            >
              <Icon name="download" size={16} />
              Download template
            </button>
          </div>

          {!preview ? (
            <div className="import-guide">
              <h3 className="drawer-h3">How the import works</h3>
              <ol className="import-steps">
                <li>Download the template and fill one member per row.</li>
                <li>
                  <strong>full_name</strong> and <strong>phone</strong> are required. Everything else is optional.
                </li>
                <li>
                  Use a plan name from your Plans page (for example <em>Monthly</em>) to link the plan, or type any other plan name
                  with its amount and days.
                </li>
                <li>Dates can be YYYY-MM-DD or DD/MM/YYYY. Blank join date means today.</li>
                <li>Upload the CSV, check the preview, then import. Invalid rows are skipped and explained.</li>
              </ol>
            </div>
          ) : (
            <div className="import-preview">
              <div className="import-summary">
                <div>
                  <strong>{preview.fileName}</strong>
                  <div className="muted small">
                    {preview.rows.length} {preview.rows.length === 1 ? 'row' : 'rows'} found · {readyRows.length} ready ·{' '}
                    {preview.rows.filter((r) => r.status === 'Skipped').length} skipped
                  </div>
                </div>
                <div className="row-actions">
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => {
                      setPreview(null)
                      setResult(null)
                      setParseError(null)
                    }}
                    disabled={importing}
                  >
                    Cancel
                  </button>
                  <button
                    type="button"
                    className="btn btn-primary btn-sm"
                    onClick={() => void runImport()}
                    disabled={importing || readyRows.length === 0}
                  >
                    <Icon name="upload" size={14} />
                    {importing ? 'Importing…' : `Import ${readyRows.length} ${readyRows.length === 1 ? 'member' : 'members'}`}
                  </button>
                </div>
              </div>

              {preview.rows.length === 0 ? (
                <EmptyState icon="upload" title="No data rows found" text="The file has a header but no member rows below it." />
              ) : (
                <div className="table-wrap import-table-wrap">
                  <table className="data-table data-table-compact">
                    <thead>
                      <tr>
                        <th>Line</th>
                        <th>Name</th>
                        <th>Phone</th>
                        <th>Plan</th>
                        <th>Joined</th>
                        <th>Status</th>
                      </tr>
                    </thead>
                    <tbody>
                      {preview.rows.map((row, index) => (
                        <tr key={`${row.line}-${index}`}>
                          <td className="cell-mono">{row.line}</td>
                          <td>{row.name}</td>
                          <td>{row.phone || '—'}</td>
                          <td>{row.plan || '—'}</td>
                          <td>{row.joined || '—'}</td>
                          <td>
                            {row.status === 'Ready' ? (
                              <Badge tone="green">Ready · {row.message}</Badge>
                            ) : (
                              <Badge tone="red">Skipped · {row.message}</Badge>
                            )}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
              {skippedRows.length > 0 && readyRows.length === 0 ? (
                <p className="hint">Fix the skipped rows in your spreadsheet and upload again.</p>
              ) : null}
            </div>
          )}
        </SectionCard>
      </div>

      <div className="note-card">
        <Icon name="info" size={17} />
        <div>
          <strong>Where is my data stored?</strong>
          <p>
            With online accounts, your gym data lives in the Kaustav Fitness backend and is visible only to you and the team you
            invite. Demo mode keeps everything on this device. Download a JSON backup before making big changes.
          </p>
        </div>
      </div>
    </div>
  )
}
