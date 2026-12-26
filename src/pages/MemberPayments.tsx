import { useMemo, useState } from 'react'
import { useAuth } from '../auth/AuthContext'
import { useData } from '../data/DataContext'
import { useLanguage } from '../i18n'
import { Icon } from '../components/Icon'
import { ReceiptModal } from '../components/ReceiptModal'
import { UpiQrModal } from '../components/UpiQrModal'
import { Badge, EmptyState, PageHead, SectionCard } from '../components/ui'
import { memberStatus } from '../lib/derive'
import { fmtDate, fmtDateShort, inr, todayISO } from '../lib/format'
import type { Member } from '../lib/types'

export default function MemberPayments() {
  const { user } = useAuth()
  const { data } = useData()
  const { t } = useLanguage()
  const today = todayISO()
  const [qrOpen, setQrOpen] = useState(false)
  const [receiptId, setReceiptId] = useState<number | null>(null)

  const member = useMemo<Member | null>(() => {
    if (!data.members.length) return null
    return data.members.find((m) => m.id === user?.memberId) ?? data.members[0]
  }, [data.members, user?.memberId])

  const payments = useMemo(
    () => (member ? data.payments.filter((p) => p.member_id === member.id) : []),
    [data.payments, member],
  )

  const receipt = receiptId ? data.payments.find((p) => p.id === receiptId) ?? null : null
  const totalPaid = payments.reduce((sum, p) => sum + p.amount, 0)
  const info = member ? memberStatus(member, today) : null
  const dueNow = info && info.dueAmount > 0 ? info.dueAmount : 0

  if (!member || !info) {
    return (
      <div className="page">
        <PageHead eyebrow="My khata" title={t('Payments')} subtitle="Your receipts and payment history." />
        <div className="card">
          <EmptyState
            icon="receipt"
            title="Your account isn't linked to a member record yet"
            text="Ask the gym owner to link your account under Settings → Team & access. Once linked, your plan, receipts and dues will show here."
          />
        </div>
      </div>
    )
  }

  return (
    <div className="page">
      <PageHead
        eyebrow="My khata"
        title={t('Payments')}
        subtitle="Your membership, receipts and payment history."
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setQrOpen(true)}>
            <Icon name="qr" size={16} />
            Pay via UPI
          </button>
        }
      />

      <div className="plan-card ledger-grid">
        <div className="plan-card-main">
          <div className="plan-card-eyebrow">Current membership</div>
          <div className="plan-card-name">{member.plan_name || 'No plan set'}</div>
          <div className="plan-card-meta">
            {member.plan_start && member.plan_end
              ? `${fmtDate(member.plan_start)} → ${fmtDate(member.plan_end)}`
              : 'Talk to the front desk to set up your plan'}
          </div>
          <div className="hero-chips">
            <span className="hero-chip">
              <Icon name={info.state === 'active' ? 'checkCircle' : 'clock'} size={14} />
              {info.state === 'active'
                ? 'Active'
                : info.state === 'expiring'
                  ? info.daysLeft === 0
                    ? 'Ends today'
                    : `${info.daysLeft} days left`
                  : info.state === 'due'
                    ? info.daysLate > 0
                      ? `${info.daysLate} days past due`
                      : 'Fees due'
                    : 'Inactive'}
            </span>
            {member.plan_name ? <span className="hero-chip">{inr(member.plan_amount)} · {member.plan_duration_days || 0} days</span> : null}
          </div>
        </div>
        <div className="plan-card-side">
          {dueNow > 0 ? (
            <div className="plan-due">
              <span>Pending fees</span>
              <strong>{inr(dueNow)}</strong>
              <button type="button" className="btn btn-accent btn-sm" onClick={() => setQrOpen(true)}>
                <Icon name="qr" size={14} />
                Pay with UPI
              </button>
            </div>
          ) : (
            <div className="plan-paid">
              <Icon name="checkCircle" size={22} />
              <div>
                <strong>You&apos;re all paid up</strong>
                <span>No pending fees right now.</span>
              </div>
            </div>
          )}
        </div>
      </div>

      <div className="stat-grid stat-grid-3">
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Total paid</span>
            <span className="stat-icon">
              <Icon name="wallet" size={17} />
            </span>
          </div>
          <div className="stat-value">{inr(totalPaid)}</div>
          <div className="stat-sub">Since you joined</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Receipts</span>
            <span className="stat-icon">
              <Icon name="receipt" size={17} />
            </span>
          </div>
          <div className="stat-value">{payments.length}</div>
          <div className="stat-sub">Tap any receipt to view</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Member since</span>
            <span className="stat-icon">
              <Icon name="calendar" size={17} />
            </span>
          </div>
          <div className="stat-value stat-value-sm">{fmtDate(member.join_date)}</div>
          <div className="stat-sub">{fmtDateShort(today)} today</div>
        </div>
      </div>

      <SectionCard icon="receipt" title="Receipts" subtitle="Your recorded fee payments">
        {payments.length === 0 ? (
          <EmptyState icon="receipt" title="No payments recorded yet" text="Receipts appear here as soon as the front desk records a fee." />
        ) : (
          <ul className="row-list">
            {payments.map((payment) => (
              <li key={payment.id}>
                <button type="button" className="list-row list-row-btn" onClick={() => setReceiptId(payment.id)}>
                  <span className="pay-icon">
                    <Icon name={payment.method === 'upi' ? 'qr' : payment.method === 'card' ? 'card' : 'wallet'} size={17} />
                  </span>
                  <span className="row-main">
                    <span className="row-title">{inr(payment.amount)}</span>
                    <span className="row-sub">
                      {fmtDate(payment.paid_on)} · {payment.receipt_no || 'Receipt'}
                      {payment.period_start && payment.period_end
                        ? ` · ${fmtDateShort(payment.period_start)} – ${fmtDateShort(payment.period_end)}`
                        : ''}
                    </span>
                  </span>
                  <Badge tone={payment.method === 'upi' ? 'sky' : 'green'}>{payment.method.toUpperCase()}</Badge>
                  <Icon name="chevronRight" size={16} />
                </button>
              </li>
            ))}
          </ul>
        )}
      </SectionCard>

      <div className="note-card">
        <Icon name="info" size={17} />
        <div>
          <strong>How to pay at {data.settings.gym_name}</strong>
          <p>
            Pay by UPI using the QR (tap <em>Pay via UPI</em>), or at the front desk by cash or card. The desk will record
            your payment and a receipt will appear here instantly.
          </p>
        </div>
      </div>

      <UpiQrModal open={qrOpen} onClose={() => setQrOpen(false)} memberId={member.id} lockMember />
      <ReceiptModal
        open={receipt !== null}
        payment={receipt}
        member={member}
        settings={data.settings}
        onClose={() => setReceiptId(null)}
      />

      <p className="sr-only">{t('Payments')}</p>
    </div>
  )
}
