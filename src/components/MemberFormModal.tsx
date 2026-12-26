import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Modal } from './ui'
import { Icon } from './Icon'
import { useToast } from './Toast'
import { useData } from '../data/DataContext'
import { addDays, fmtDate, inr, normalizePhone, todayISO, toNumber, validEmail } from '../lib/format'
import { errorMessage } from '../lib/store/store'
import type { Gender, Member, MemberInput, MemberStatus } from '../lib/types'

interface MemberFormModalProps {
  open: boolean
  onClose: () => void
  member: Member | null
  onSaved?: (member: Member) => void
}

export function MemberFormModal({ open, onClose, member, onSaved }: MemberFormModalProps) {
  const { data, addMember, updateMember } = useData()
  const { toast } = useToast()
  const plans = useMemo(() => [...data.plans].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id), [data.plans])

  const [fullName, setFullName] = useState('')
  const [phone, setPhone] = useState('')
  const [email, setEmail] = useState('')
  const [gender, setGender] = useState<'' | Gender>('')
  const [address, setAddress] = useState('')
  const [emergency, setEmergency] = useState('')
  const [notes, setNotes] = useState('')
  const [joinDate, setJoinDate] = useState(todayISO())
  const [planId, setPlanId] = useState('')
  const [customName, setCustomName] = useState('')
  const [customAmount, setCustomAmount] = useState('')
  const [customDuration, setCustomDuration] = useState('30')
  const [planStart, setPlanStart] = useState(todayISO())
  const [startTouched, setStartTouched] = useState(false)
  const [status, setStatus] = useState<MemberStatus>('active')
  const [busy, setBusy] = useState(false)
  const [error, setError] = useState<string | null>(null)

  useEffect(() => {
    if (!open) return
    setError(null)
    setStartTouched(false)
    if (member) {
      setFullName(member.full_name)
      setPhone(member.phone)
      setEmail(member.email || '')
      setGender((member.gender as '' | Gender) || '')
      setAddress(member.address || '')
      setEmergency(member.emergency_contact || '')
      setNotes(member.notes || '')
      setJoinDate(member.join_date || todayISO())
      setStatus(member.status)
      const matching = member.plan_id ? plans.find((p) => p.id === member.plan_id) : undefined
      if (matching) {
        setPlanId(String(matching.id))
      } else if (member.plan_name || member.plan_amount > 0) {
        setPlanId('custom')
        setCustomName(member.plan_name || 'Membership')
        setCustomAmount(String(member.plan_amount || ''))
        setCustomDuration(String(member.plan_duration_days || 30))
      } else {
        setPlanId('')
      }
      setPlanStart(member.plan_start || todayISO())
    } else {
      setFullName('')
      setPhone('')
      setEmail('')
      setGender('')
      setAddress('')
      setEmergency('')
      setNotes('')
      const today = todayISO()
      setJoinDate(today)
      setStatus('active')
      const firstPlan = plans.find((p) => p.active) ?? plans[0]
      setPlanId(firstPlan ? String(firstPlan.id) : '')
      setCustomName('')
      setCustomAmount('')
      setCustomDuration('30')
      setPlanStart(today)
    }
  }, [open, member, plans])

  const activePlan = planId && planId !== 'custom' && planId !== '' ? plans.find((p) => String(p.id) === planId) ?? null : null
  const planName = activePlan ? activePlan.name : planId === 'custom' ? customName.trim() || null : null
  const planAmount = activePlan ? activePlan.price : planId === 'custom' ? Math.max(0, toNumber(customAmount)) : 0
  const durationDays = activePlan
    ? activePlan.duration_days
    : planId === 'custom'
      ? Math.max(0, Math.round(toNumber(customDuration)))
      : null
  const planEnd = durationDays && planStart ? addDays(planStart, durationDays - 1) : null

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    const cleanName = fullName.trim()
    if (cleanName.length < 2) {
      setError('Enter the member’s full name.')
      return
    }
    const cleanPhone = normalizePhone(phone)
    if (!cleanPhone) {
      setError('Enter a valid phone number (10 digits for India, or with country code).')
      return
    }
    const cleanEmail = email.trim()
    if (cleanEmail && !validEmail(cleanEmail)) {
      setError('Enter a valid email address, or leave it blank.')
      return
    }
    const cleanEmergency = emergency.trim() ? normalizePhone(emergency) : null
    if (emergency.trim() && !cleanEmergency) {
      setError('Enter a valid emergency contact number, or leave it blank.')
      return
    }
    if (planId === 'custom') {
      if (!customName.trim()) {
        setError('Enter a name for the custom plan.')
        return
      }
      if (!(durationDays && durationDays >= 1 && durationDays <= 3650)) {
        setError('Custom plan duration must be between 1 and 3650 days.')
        return
      }
    }
    if (planId && planId !== '' && !planStart) {
      setError('Choose the date the plan starts.')
      return
    }
    const hasPlan = planId !== ''
    const input: MemberInput = {
      full_name: cleanName,
      phone: cleanPhone,
      email: cleanEmail || null,
      gender: gender || null,
      address: address.trim() || null,
      emergency_contact: cleanEmergency,
      notes: notes.trim() || null,
      join_date: joinDate || todayISO(),
      plan_id: hasPlan && activePlan ? activePlan.id : null,
      plan_name: hasPlan ? planName : null,
      plan_amount: hasPlan ? planAmount : 0,
      plan_duration_days: hasPlan ? durationDays : null,
      plan_start: hasPlan ? planStart : null,
      plan_end: hasPlan ? planEnd : null,
      status,
    }
    setBusy(true)
    try {
      const saved = member ? await updateMember(member.id, input) : await addMember(input)
      toast(member ? `${saved.full_name} updated` : `${saved.full_name} added to the gym`)
      onSaved?.(saved)
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={member ? 'Edit member' : 'Add member'}
      subtitle={member ? `Update ${member.full_name}'s details and plan.` : 'Add a new member and start their membership.'}
      size="lg"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={busy}>
            Cancel
          </button>
          <button type="submit" form="member-form" className="btn btn-primary" disabled={busy}>
            {busy ? 'Saving…' : member ? 'Save changes' : 'Add member'}
          </button>
        </>
      }
    >
      <form id="member-form" className="form" onSubmit={submit} noValidate>
        {error ? (
          <div className="alert alert-error" role="alert">
            <Icon name="alertCircle" size={17} />
            <div className="alert-body">{error}</div>
          </div>
        ) : null}

        <div className="field-row">
          <div className="field">
            <label className="label" htmlFor="member-name">
              Full name
            </label>
            <input
              id="member-name"
              className="input"
              value={fullName}
              onChange={(e) => setFullName(e.target.value)}
              placeholder="Rituraj Gogoi"
              autoComplete="off"
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="member-phone">
              Phone (WhatsApp)
            </label>
            <input
              id="member-phone"
              className="input"
              inputMode="tel"
              value={phone}
              onChange={(e) => setPhone(e.target.value)}
              placeholder="98640 12345"
              autoComplete="off"
            />
          </div>
        </div>

        <div className="field-row">
          <div className="field">
            <label className="label" htmlFor="member-email">
              Email (optional)
            </label>
            <input
              id="member-email"
              className="input"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              placeholder="member@example.com"
              autoComplete="off"
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="member-gender">
              Gender (optional)
            </label>
            <select id="member-gender" className="input" value={gender} onChange={(e) => setGender(e.target.value as '' | Gender)}>
              <option value="">Not specified</option>
              <option value="female">Female</option>
              <option value="male">Male</option>
              <option value="other">Other</option>
            </select>
          </div>
        </div>

        <div className="field-row">
          <div className="field">
            <label className="label" htmlFor="member-address">
              Address (optional)
            </label>
            <input
              id="member-address"
              className="input"
              value={address}
              onChange={(e) => setAddress(e.target.value)}
              placeholder="Chapakhowa, Sadiya"
            />
          </div>
          <div className="field">
            <label className="label" htmlFor="member-emergency">
              Emergency contact (optional)
            </label>
            <input
              id="member-emergency"
              className="input"
              inputMode="tel"
              value={emergency}
              onChange={(e) => setEmergency(e.target.value)}
              placeholder="Phone number"
            />
          </div>
        </div>

        <div className="form-divider" />

        <div className="field-row">
          <div className="field">
            <label className="label" htmlFor="member-plan">
              Membership plan
            </label>
            <select
              id="member-plan"
              className="input"
              value={planId}
              onChange={(e) => {
                const value = e.target.value
                setPlanId(value)
                if (value === 'custom' && !customName) {
                  setCustomName('')
                  setCustomAmount('')
                  setCustomDuration('30')
                }
              }}
            >
              {plans.map((p) => (
                <option key={p.id} value={p.id}>
                  {p.name} · {inr(p.price)} / {p.duration_days}d{p.active ? '' : ' (inactive)'}
                </option>
              ))}
              <option value="custom">Custom plan…</option>
              <option value="">No plan yet</option>
            </select>
          </div>
          <div className="field">
            <label className="label" htmlFor="member-join">
              Joined on
            </label>
            <input
              id="member-join"
              type="date"
              className="input"
              value={joinDate}
              onChange={(e) => {
                const value = e.target.value || todayISO()
                setJoinDate(value)
                if (!startTouched && planStart === joinDate) setPlanStart(value)
              }}
            />
          </div>
        </div>

        {planId === 'custom' ? (
          <div className="field-row field-row-3">
            <div className="field">
              <label className="label" htmlFor="member-custom-name">
                Plan name
              </label>
              <input
                id="member-custom-name"
                className="input"
                value={customName}
                onChange={(e) => setCustomName(e.target.value)}
                placeholder="Personal training"
                maxLength={60}
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="member-custom-amount">
                Fee (₹)
              </label>
              <input
                id="member-custom-amount"
                className="input"
                inputMode="decimal"
                value={customAmount}
                onChange={(e) => setCustomAmount(e.target.value.replace(/[^\d.]/g, ''))}
                placeholder="2500"
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="member-custom-days">
                Days
              </label>
              <input
                id="member-custom-days"
                className="input"
                inputMode="numeric"
                value={customDuration}
                onChange={(e) => setCustomDuration(e.target.value.replace(/\D/g, ''))}
                placeholder="30"
              />
            </div>
          </div>
        ) : null}

        {planId !== '' ? (
          <>
            <div className="field-row">
              <div className="field">
                <label className="label" htmlFor="member-plan-start">
                  Plan starts on
                </label>
                <input
                  id="member-plan-start"
                  type="date"
                  className="input"
                  value={planStart}
                  onChange={(e) => {
                    setPlanStart(e.target.value || todayISO())
                    setStartTouched(true)
                  }}
                />
              </div>
              <div className="field">
                <span className="label">Status</span>
                <div className="chip-row" role="group" aria-label="Membership status">
                  <button
                    type="button"
                    className={`chip${status === 'active' ? ' chip-active' : ''}`}
                    onClick={() => setStatus('active')}
                    aria-pressed={status === 'active'}
                  >
                    Active
                  </button>
                  <button
                    type="button"
                    className={`chip${status === 'inactive' ? ' chip-active' : ''}`}
                    onClick={() => setStatus('inactive')}
                    aria-pressed={status === 'inactive'}
                  >
                    Inactive
                  </button>
                </div>
              </div>
            </div>
            {planEnd ? (
              <div className="plan-preview">
                <Icon name="calendar" size={16} />
                <span>
                  <strong>{planName || 'Plan'}</strong> · {inr(planAmount)} · {fmtDate(planStart)} → <strong>{fmtDate(planEnd)}</strong> (
                  {durationDays} days)
                </span>
              </div>
            ) : null}
          </>
        ) : (
          <div className="field">
            <span className="label">Status</span>
            <div className="chip-row" role="group" aria-label="Membership status">
              <button
                type="button"
                className={`chip${status === 'active' ? ' chip-active' : ''}`}
                onClick={() => setStatus('active')}
                aria-pressed={status === 'active'}
              >
                Active
              </button>
              <button
                type="button"
                className={`chip${status === 'inactive' ? ' chip-active' : ''}`}
                onClick={() => setStatus('inactive')}
                aria-pressed={status === 'inactive'}
              >
                Inactive
              </button>
            </div>
            <div className="field-hint">A member without a plan shows up under dues with no amount. Assign a plan any time.</div>
          </div>
        )}

        <div className="field">
          <label className="label" htmlFor="member-notes">
            Notes (optional)
          </label>
          <textarea
            id="member-notes"
            className="input"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Injuries, preferences, medical notes…"
            maxLength={500}
          />
        </div>
      </form>
    </Modal>
  )
}
