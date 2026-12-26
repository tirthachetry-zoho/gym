import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { useData } from '../data/DataContext'
import { useLanguage } from '../i18n'
import { CollectFeeModal } from '../components/CollectFeeModal'
import { Icon } from '../components/Icon'
import { ReceiptModal } from '../components/ReceiptModal'
import { UpiQrModal } from '../components/UpiQrModal'
import { useToast } from '../components/Toast'
import { Avatar, Badge, ConfirmModal, EmptyState, PageHead, type Tone } from '../components/ui'
import { dashboardStats } from '../lib/derive'
import { addMonthsToKey, fmtDate, fmtDateShort, inr, monthKey, monthLabelFromKey, todayISO } from '../lib/format'
import { errorMessage } from '../lib/store/store'
import type { PayMethod, Payment } from '../lib/types'
import MemberPayments from './MemberPayments'

const METHOD_TONE: Record<PayMethod, Tone> = { cash: 'green', upi: 'sky', card: 'amber', other: 'slate' }
const METHODS: PayMethod[] = ['cash', 'upi', 'card', 'other']

export default function Payments() {
  const { user } = useAuth()
  if (user?.role === 'member') return <MemberPayments />
  return <GymPayments />
}

function GymPayments() {
  const { data, deletePayment } = useData()
  const { t } = useLanguage()
  const { toast } = useToast()
  const today = todayISO()
  const [searchParams, setSearchParams] = useSearchParams()

  const [month, setMonth] = useState<string>('all')
  const [method, setMethod] = useState<'all' | PayMethod>('all')
  const [query, setQuery] = useState('')
  const [collectOpen, setCollectOpen] = useState(false)
  const [collectFor, setCollectFor] = useState<number | null>(null)
  const [qrOpen, setQrOpen] = useState(false)
  const [receipt, setReceipt] = useState<Payment | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Payment | null>(null)
  const [deleting, setDeleting] = useState(false)

  useEffect(() => {
    if (searchParams.get('collect') === '1') {
      setCollectFor(null)
      setCollectOpen(true)
      const next = new URLSearchParams(searchParams)
      next.delete('collect')
      setSearchParams(next, { replace: true })
    }
  }, [searchParams, setSearchParams])

  const stats = useMemo(() => dashboardStats(data, today), [data, today])
  const memberMap = useMemo(() => new Map(data.members.map((m) => [m.id, m])), [data.members])

  const monthOptions = useMemo(() => {
    const current = monthKey(today)
    const keys = new Set<string>()
    for (let i = 0; i < 12; i += 1) keys.add(addMonthsToKey(current, -i))
    for (const p of data.payments) keys.add(monthKey(p.paid_on))
    return Array.from(keys).sort((a, b) => b.localeCompare(a))
  }, [data.payments, today])

  const rows = useMemo(() => {
    const q = query.trim().toLowerCase()
    const digits = q.replace(/\D/g, '')
    return data.payments
      .filter((p) => (month === 'all' ? true : monthKey(p.paid_on) === month))
      .filter((p) => (method === 'all' ? true : p.method === method))
      .filter((p) => {
        if (!q) return true
        const member = memberMap.get(p.member_id)
        if (member?.full_name.toLowerCase().includes(q)) return true
        if (digits && member?.phone.includes(digits)) return true
        if (p.receipt_no?.toLowerCase().includes(q)) return true
        if (p.note?.toLowerCase().includes(q)) return true
        return false
      })
      .sort((a, b) => b.paid_on.localeCompare(a.paid_on) || b.id - a.id)
  }, [data.payments, month, method, query, memberMap])

  const filteredTotal = rows.reduce((sum, p) => sum + p.amount, 0)

  const openCollect = (memberId: number | null = null) => {
    setCollectFor(memberId)
    setCollectOpen(true)
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deletePayment(deleteTarget.id)
      toast('Payment entry removed. The member’s plan dates were not changed.')
      setDeleteTarget(null)
    } catch (e) {
      toast(errorMessage(e), 'error')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="page">
      <PageHead
        eyebrow="Khata"
        title={t('Payments')}
        subtitle="Fees collected, receipts and pending dues."
        actions={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setQrOpen(true)}>
              <Icon name="qr" size={16} />
              UPI QR
            </button>
            <button type="button" className="btn btn-accent" onClick={() => openCollect(null)}>
              <Icon name="wallet" size={16} />
              {t('Collect fee')}
            </button>
          </>
        }
      />

      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Collected this month</span>
            <span className="stat-icon">
              <Icon name="wallet" size={17} />
            </span>
          </div>
          <div className="stat-value">{inr(stats.collectedMonth)}</div>
          <div className="stat-sub">{stats.receiptsMonth} receipts</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Collected today</span>
            <span className="stat-icon">
              <Icon name="clock" size={17} />
            </span>
          </div>
          <div className="stat-value">{inr(stats.collectedToday)}</div>
          <div className="stat-sub">{fmtDate(today)}</div>
        </div>
        <div className="stat-card stat-card-sun">
          <div className="stat-top">
            <span className="stat-label">Fees outstanding</span>
            <span className="stat-icon">
              <Icon name="alertCircle" size={17} />
            </span>
          </div>
          <div className="stat-value">{inr(stats.duesTotal)}</div>
          <div className="stat-sub">
            {stats.dues.length} {stats.dues.length === 1 ? 'member' : 'members'} with dues
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Showing</span>
            <span className="stat-icon">
              <Icon name="receipt" size={17} />
            </span>
          </div>
          <div className="stat-value">{inr(filteredTotal)}</div>
          <div className="stat-sub">
            {rows.length} {rows.length === 1 ? 'receipt' : 'receipts'} in this view
          </div>
        </div>
      </div>

      <div className="toolbar">
        <div className="search-box">
          <Icon name="search" size={16} />
          <input
            className="input input-search"
            placeholder="Search member, receipt no or note…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search payments"
          />
          {query ? (
            <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="Clear search">
              <Icon name="x" size={14} />
            </button>
          ) : null}
        </div>
        <div className="toolbar-selects">
          <select
            className="input input-compact"
            value={month}
            onChange={(e) => setMonth(e.target.value)}
            aria-label="Filter by month"
          >
            <option value="all">All months</option>
            {monthOptions.map((key) => (
              <option key={key} value={key}>
                {monthLabelFromKey(key)}
              </option>
            ))}
          </select>
          <select
            className="input input-compact"
            value={method}
            onChange={(e) => setMethod(e.target.value as 'all' | PayMethod)}
            aria-label="Filter by payment method"
          >
            <option value="all">All methods</option>
            {METHODS.map((m) => (
              <option key={m} value={m}>
                {m === 'upi' ? 'UPI' : m[0].toUpperCase() + m.slice(1)}
              </option>
            ))}
          </select>
        </div>
      </div>

      <div className="card table-card">
        {rows.length === 0 ? (
          <EmptyState
            icon="wallet"
            title={data.payments.length === 0 ? 'No payments yet' : 'No payments match these filters'}
            text={
              data.payments.length === 0
                ? 'Collect the first fee and a receipt with a printable copy will be created.'
                : 'Try another month, method or search term.'
            }
            action={
              data.payments.length === 0 ? (
                <button type="button" className="btn btn-accent" onClick={() => openCollect(null)}>
                  <Icon name="wallet" size={16} />
                  Collect fee
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Receipt</th>
                  <th>Member</th>
                  <th className="th-right">Amount</th>
                  <th>Method</th>
                  <th>Paid on</th>
                  <th>Plan period</th>
                  <th className="th-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((payment) => {
                  const member = memberMap.get(payment.member_id)
                  return (
                    <tr key={payment.id} className="row-click" onClick={() => setReceipt(payment)}>
                      <td>
                        <div className="cell-mono">{payment.receipt_no || '—'}</div>
                        {payment.note ? <div className="cell-sub cell-note">{payment.note}</div> : null}
                      </td>
                      <td>
                        <div className="cell-person">
                          <Avatar name={member?.full_name || '?'} size="sm" />
                          <div>
                            <div className="cell-title">{member?.full_name || 'Removed member'}</div>
                            <div className="cell-sub">{member?.plan_name || ''}</div>
                          </div>
                        </div>
                      </td>
                      <td className="th-right">
                        <span className="amount-strong">{inr(payment.amount)}</span>
                      </td>
                      <td>
                        <Badge tone={METHOD_TONE[payment.method]}>{payment.method === 'upi' ? 'UPI' : payment.method[0].toUpperCase() + payment.method.slice(1)}</Badge>
                      </td>
                      <td>{fmtDate(payment.paid_on)}</td>
                      <td>
                        {payment.period_start && payment.period_end ? (
                          <span className="cell-period">
                            {fmtDateShort(payment.period_start)} – {fmtDateShort(payment.period_end)}
                          </span>
                        ) : (
                          <span className="muted">—</span>
                        )}
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => setReceipt(payment)}
                            title="View receipt"
                            aria-label="View receipt"
                          >
                            <Icon name="receipt" size={16} />
                          </button>
                          <button
                            type="button"
                            className="icon-btn icon-btn-danger"
                            onClick={() => setDeleteTarget(payment)}
                            title="Delete payment"
                            aria-label="Delete payment"
                          >
                            <Icon name="trash" size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  )
                })}
              </tbody>
            </table>
          </div>
        )}
      </div>

      <CollectFeeModal open={collectOpen} onClose={() => setCollectOpen(false)} memberId={collectFor} />
      <UpiQrModal open={qrOpen} onClose={() => setQrOpen(false)} />
      <ReceiptModal
        open={receipt !== null}
        payment={receipt}
        member={receipt ? memberMap.get(receipt.member_id) ?? null : null}
        settings={data.settings}
        onClose={() => setReceipt(null)}
      />
      <ConfirmModal
        open={deleteTarget !== null}
        title="Delete this payment?"
        message={
          <>
            The receipt <strong>{deleteTarget?.receipt_no || ''}</strong> ({deleteTarget ? inr(deleteTarget.amount) : ''}) will be
            removed permanently. The member&apos;s current plan dates stay as they are.
          </>
        }
        confirmLabel="Delete payment"
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />
      <p className="sr-only">{t('Payments')}</p>
    </div>
  )
}
