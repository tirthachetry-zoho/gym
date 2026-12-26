import { useCallback, useEffect, useMemo, useState } from 'react'
import { Modal } from './ui'
import { Icon } from './Icon'
import { ReceiptModal } from './ReceiptModal'
import { useToast } from './Toast'
import { useData } from '../data/DataContext'
import { addDays, fmtDate, inr, todayISO } from '../lib/format'
import { memberStatus } from '../lib/derive'
import { errorMessage } from '../lib/store/store'
import type { Member, PayMethod, Payment, Plan } from '../lib/types'

interface CollectFeeModalProps {
  open: boolean
  onClose: () => void
  memberId?: number | null
  /** Called after a payment is saved (before/independently of closing the receipt). */
  onDone?: () => void
  /** Open the UPI QR directly from the collect dialog. */
  onShowQr?: () => void
}

const METHODS: { id: PayMethod; label: string; icon: 'wallet' | 'qr' | 'card' | 'receipt' }[] = [
  { id: 'cash', label: 'Cash', icon: 'wallet' },
  { id: 'upi', label: 'UPI', icon: 'qr' },
  { id: 'card', label: 'Card', icon: 'card' },
  { id: 'other', label: 'Other', icon: 'receipt' },
]

function renewalStart(member: Member | null, paidOn: string): string {
  if (!member || member.status !== 'active') return paidOn
  if (member.plan_end && member.plan_end >= paidOn) return addDays(member.plan_end, 1)
  return paidOn
}

export function CollectFeeModal({ open, onClose, memberId = null, onDone }: CollectFeeModalProps) {
  const { data, collectPayment } = useData()
  const { toast } = useToast()
  const plans = useMemo(() => data.plans.filter((p) => p.active), [data.plans])
  const sortedMembers = useMemo(
    () =>
      [...data.members].sort((a, b) => {
        const da = memberStatus(a).state === 'due' ? 0 : 1
        const db = memberStatus(b).state === 'due' ? 0 : 1
        return da - db || a.full_name.localeCompare(b.full_name)
      }),
    [data.members],
  )

  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [planSel, setPlanSel] = useState<string>('')
  const [customName, setCustomName] = useState('')
  const [customDuration, setCustomDuration] = useState('30')
  const [amount, setAmount] = useState('')
  const [method, setMethod] = useState<PayMethod>('cash')
  const [paidOn, setPaidOn] = useState(todayISO())
  const [periodStart, setPeriodStart] = useState(todayISO())
  const [startTouched, setStartTouched] = useState(false)
  const [note, setNote] = useState('')
  const [updateMember, setUpdateMember] = useState(true)
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [receipt, setReceipt] = useState<{ payment: Payment; member: Member } | null>(null)

  const member = useMemo(() => data.members.find((m) => m.id === selectedId) ?? null, [data.members, selectedId])

  const applyMemberDefaults = useCallback(
    (m: Member | null, planList: Plan[], paidDate: string) => {
      if (!m) {
        setPlanSel(planList[0] ? String(planList[0].id) : '')
        setAmount('')
        setPeriodStart(paidDate)
        return
      }
      const matching = m.plan_id ? planList.find((p) => p.id === m.plan_id) : undefined
      const fallback = planList[0]
      if (matching) {
        setPlanSel(String(matching.id))
        setAmount(String(matching.price))
      } else if (fallback && !m.plan_id && !(m.plan_amount > 0)) {
        setPlanSel(String(fallback.id))
        setAmount(String(fallback.price))
      } else if (fallback && m.plan_name) {
        // The member's plan was removed or is inactive: keep their current terms as custom.
        setPlanSel('custom')
        setCustomName(m.plan_name)
        setCustomDuration(String(m.plan_duration_days || fallback.duration_days))
        setAmount(String(m.plan_amount || fallback.price))
      } else if (fallback) {
        setPlanSel(String(fallback.id))
        setAmount(String(fallback.price))
      } else {
        setPlanSel('custom')
        setCustomName(m.plan_name || 'Membership')
        setCustomDuration(String(m.plan_duration_days || 30))
        setAmount(String(m.plan_amount || ''))
      }
      setPeriodStart(renewalStart(m, paidDate))
    },
    [],
  )

  // Initialise the form every time the modal opens.
  useEffect(() => {
    if (!open) return
    const paidDate = todayISO()
    const targetId = memberId ?? (sortedMembers[0]?.id ?? null)
    const target = data.members.find((m) => m.id === targetId) ?? null
    setSelectedId(target ? target.id : null)
    setMethod('cash')
    setPaidOn(paidDate)
    setStartTouched(false)
    setNote('')
    setUpdateMember(true)
    setError(null)
    setReceipt(null)
    applyMemberDefaults(target, plans, paidDate)
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open, memberId])

  const activePlan = planSel !== 'custom' ? plans.find((p) => String(p.id) === planSel) ?? null : null
  const durationDays = activePlan ? activePlan.duration_days : Math.max(0, Math.round(Number(customDuration) || 0))
  const planName = activePlan ? activePlan.name : customName.trim()
  const periodEnd = periodStart && durationDays > 0 ? addDays(periodStart, durationDays - 1) : null
  const numericAmount = Math.max(0, Math.round(Number(amount) * 100) / 100)
  const status = member ? memberStatus(member) : null

  const choosePlan = (value: string) => {
    setPlanSel(value)
    if (value !== 'custom') {
      const plan = plans.find((p) => String(p.id) === value)
      if (plan) {
        setAmount(String(plan.price))
        if (!startTouched) setPeriodStart(renewalStart(member, paidOn))
      }
    } else if (member) {
      setCustomName(member.plan_name || 'Membership')
      setCustomDuration(String(member.plan_duration_days || 30))
      if (!startTouched) setPeriodStart(renewalStart(member, paidOn))
    }
  }

  const submit = async (event: React.FormEvent) => {
    event.preventDefault()
    if (!member) {
      setError('Choose the member who is paying.')
      return
    }
    if (!(numericAmount > 0)) {
      setError('Enter an amount greater than zero.')
      return
    }
    if (updateMember) {
      if (!planName) {
        setError('Enter a name for the membership plan.')
        return
      }
      if (!(durationDays > 0)) {
        setError('Plan duration must be at least 1 day.')
        return
      }
      if (!periodStart || !periodEnd) {
        setError('Choose a valid plan start date.')
        return
      }
    }
    setBusy(true)
    setError(null)
    try {
      const result = await collectPayment({
        member_id: member.id,
        amount: numericAmount,
        method,
        paid_on: paidOn,
        period_start: updateMember ? periodStart : null,
        period_end: updateMember ? periodEnd : null,
        note: note.trim() || null,
        update_member: updateMember,
        plan_id: activePlan ? activePlan.id : null,
        plan_name: updateMember ? planName : member.plan_name,
        plan_duration_days: updateMember ? durationDays : null,
      })
      const finalMember = result.member ?? member
      setReceipt({ payment: result.payment, member: finalMember })
      toast(`Payment of ${inr(result.payment.amount)} recorded for ${member.full_name}`)
      onDone?.()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const closeAll = () => {
    setReceipt(null)
    onClose()
  }

  return (
    <>
      <Modal
        open={open && !receipt}
        onClose={receipt ? closeAll : onClose}
        title="Collect fee"
        subtitle="Record a payment and renew the member's plan in one step."
        size="lg"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
              Cancel
            </button>
            <button type="submit" form="collect-fee-form" className="btn btn-accent" disabled={busy}>
              {busy ? 'Saving…' : `Save payment${numericAmount > 0 ? ` · ${inr(numericAmount)}` : ''}`}
            </button>
          </>
        }
      >
        <form id="collect-fee-form" className="form" onSubmit={submit} noValidate>
          {error ? (
            <div className="alert alert-error" role="alert">
              <Icon name="alertCircle" size={17} />
              <div className="alert-body">{error}</div>
            </div>
          ) : null}

          {data.members.length === 0 ? (
            <div className="alert alert-info">
              <Icon name="info" size={17} />
              <div className="alert-body">Add a member first, then collect their fee here.</div>
            </div>
          ) : null}

          <div className="field">
            <label className="label" htmlFor="fee-member">
              Member
            </label>
            <select
              id="fee-member"
              className="input"
              value={selectedId ?? ''}
              onChange={(e) => {
                const id = e.target.value ? Number(e.target.value) : null
                const next = data.members.find((m) => m.id === id) ?? null
                setSelectedId(id)
                setStartTouched(false)
                applyMemberDefaults(next, plans, paidOn)
              }}
            >
              {sortedMembers.map((m) => {
                const info = memberStatus(m)
                return (
                  <option key={m.id} value={m.id}>
                    {m.full_name} · {m.plan_name || 'No plan'}
                    {info.state === 'due' && info.dueAmount > 0 ? ` · due ${inr(info.dueAmount)}` : ''}
                    {info.state === 'expiring' ? ` · ${info.label}` : ''}
                  </option>
                )
              })}
            </select>
            {member && status ? (
              <div className="field-hint">
                {member.plan_name ? `${member.plan_name} · ` : ''}
                {member.plan_end ? `current plan ends ${fmtDate(member.plan_end)}` : 'no plan set'}
                {status.state === 'due' && status.dueAmount > 0 ? ` · ${inr(status.dueAmount)} pending` : ''}
              </div>
            ) : null}
          </div>

          <div className="field-row">
            <div className="field">
              <label className="label" htmlFor="fee-plan">
                Plan
              </label>
              <select id="fee-plan" className="input" value={planSel} onChange={(e) => choosePlan(e.target.value)}>
                {plans.map((p) => (
                  <option key={p.id} value={p.id}>
                    {p.name} · {inr(p.price)} / {p.duration_days}d
                  </option>
                ))}
                <option value="custom">Custom plan…</option>
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="fee-amount">
                Amount received
              </label>
              <div className="input-prefix">
                <span>₹</span>
                <input
                  id="fee-amount"
                  className="input"
                  inputMode="decimal"
                  value={amount}
                  onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))}
                  placeholder="1200"
                />
              </div>
            </div>
          </div>

          {planSel === 'custom' ? (
            <div className="field-row">
              <div className="field">
                <label className="label" htmlFor="fee-custom-name">
                  Plan name
                </label>
                <input
                  id="fee-custom-name"
                  className="input"
                  maxLength={60}
                  value={customName}
                  onChange={(e) => setCustomName(e.target.value)}
                  placeholder="Personal training"
                />
              </div>
              <div className="field">
                <label className="label" htmlFor="fee-custom-days">
                  Duration (days)
                </label>
                <input
                  id="fee-custom-days"
                  className="input"
                  inputMode="numeric"
                  value={customDuration}
                  onChange={(e) => setCustomDuration(e.target.value.replace(/\D/g, ''))}
                  placeholder="30"
                />
              </div>
            </div>
          ) : null}

          <div className="field">
            <span className="label">Payment method</span>
            <div className="chip-row" role="group" aria-label="Payment method">
              {METHODS.map((m) => (
                <button
                  key={m.id}
                  type="button"
                  className={`chip${method === m.id ? ' chip-active' : ''}`}
                  onClick={() => setMethod(m.id)}
                  aria-pressed={method === m.id}
                >
                  <Icon name={m.icon} size={15} />
                  {m.label}
                </button>
              ))}
            </div>
          </div>

          <div className="field-row">
            <div className="field">
              <label className="label" htmlFor="fee-paid-on">
                Paid on
              </label>
              <input
                id="fee-paid-on"
                type="date"
                className="input"
                value={paidOn}
                onChange={(e) => {
                  const next = e.target.value || todayISO()
                  setPaidOn(next)
                  if (!startTouched) setPeriodStart(renewalStart(member, next))
                }}
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="fee-period-start">
                New plan starts
              </label>
              <input
                id="fee-period-start"
                type="date"
                className="input"
                value={periodStart}
                disabled={!updateMember}
                onChange={(e) => {
                  setPeriodStart(e.target.value || todayISO())
                  setStartTouched(true)
                }}
              />
            </div>
          </div>

          {updateMember && durationDays > 0 && periodEnd ? (
            <div className="plan-preview">
              <Icon name="calendar" size={16} />
              <span>
                <strong>{planName || 'Plan'}</strong> · {fmtDate(periodStart)} → <strong>{fmtDate(periodEnd)}</strong> ·{' '}
                {durationDays} days
              </span>
            </div>
          ) : null}

          <div className="field">
            <label className="label" htmlFor="fee-note">
              Note (optional)
            </label>
            <input
              id="fee-note"
              className="input"
              maxLength={120}
              value={note}
              onChange={(e) => setNote(e.target.value)}
              placeholder="Cash at front desk, part payment…"
            />
          </div>

          <label className="field-check">
            <input
              type="checkbox"
              checked={updateMember}
              onChange={(e) => {
                setUpdateMember(e.target.checked)
                if (e.target.checked && !startTouched) setPeriodStart(renewalStart(member, paidOn))
              }}
            />
            <span>
              <strong>Renew the member's plan</strong>
              <span className="field-hint block">
                Sets their plan to {planName || 'the selected plan'} for the new period. Uncheck for a part payment or
                donation where the plan dates should stay the same.
              </span>
            </span>
          </label>
        </form>
      </Modal>

      <ReceiptModal
        open={Boolean(receipt)}
        payment={receipt?.payment ?? null}
        member={receipt?.member ?? null}
        settings={data.settings}
        onClose={closeAll}
      />
    </>
  )
}
