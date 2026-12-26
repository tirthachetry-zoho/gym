import { useEffect, useMemo, useState } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useData } from '../data/DataContext'
import { useLanguage } from '../i18n'
import { CollectFeeModal } from '../components/CollectFeeModal'
import { Icon } from '../components/Icon'
import { MemberFormModal } from '../components/MemberFormModal'
import { ReceiptModal } from '../components/ReceiptModal'
import { useToast } from '../components/Toast'
import { Avatar, Badge, ConfirmModal, Drawer, EmptyState, PageHead, type Tone } from '../components/ui'
import { memberStatus, reminderMessage, searchMembers, type MemberState } from '../lib/derive'
import { diffDays, fmtDate, fmtDateTime, formatPhone, fmtTime, inr, localDateOf, todayISO, waLink } from '../lib/format'
import { errorMessage } from '../lib/store/store'
import type { Member, Payment } from '../lib/types'

type Filter = 'all' | 'active' | 'due' | 'expiring' | 'inactive'

const FILTERS: { id: Filter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'active', label: 'Active' },
  { id: 'due', label: 'Due' },
  { id: 'expiring', label: 'Expiring' },
  { id: 'inactive', label: 'Inactive' },
]

const STATE_TONE: Record<MemberState, Tone> = { active: 'green', expiring: 'amber', due: 'red', inactive: 'slate' }

function statusLabel(state: MemberState, daysLate: number, fallback: string): string {
  if (state === 'active') return 'Active'
  if (state === 'expiring') return fallback
  if (state === 'due') return daysLate > 0 ? `${daysLate}d late` : 'No plan'
  return 'Inactive'
}

function matchesFilter(state: MemberState, filter: Filter): boolean {
  if (filter === 'all') return true
  if (filter === 'active') return state === 'active' || state === 'expiring'
  return state === filter
}

export default function Members() {
  const { data, addCheckin, deleteMember } = useData()
  const { settings } = data
  const { t } = useLanguage()
  const { toast } = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const today = todayISO()

  const initialFilter = (searchParams.get('filter') as Filter | null) ?? 'all'
  const [filter, setFilter] = useState<Filter>(FILTERS.some((f) => f.id === initialFilter) ? initialFilter : 'all')
  const [query, setQuery] = useState('')
  const [addOpen, setAddOpen] = useState(false)
  const [editMember, setEditMember] = useState<Member | null>(null)
  const [viewId, setViewId] = useState<number | null>(null)
  const [collectFor, setCollectFor] = useState<number | null>(null)
  const [collectOpen, setCollectOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Member | null>(null)
  const [deleting, setDeleting] = useState(false)
  const [receipt, setReceipt] = useState<Payment | null>(null)
  const [checkingIn, setCheckingIn] = useState(false)

  useEffect(() => {
    if (searchParams.get('add') === '1') {
      setAddOpen(true)
      const next = new URLSearchParams(searchParams)
      next.delete('add')
      setSearchParams(next, { replace: true })
    }
  }, [searchParams, setSearchParams])

  const counts = useMemo(() => {
    const c: Record<Filter, number> = { all: data.members.length, active: 0, due: 0, expiring: 0, inactive: 0 }
    for (const m of data.members) {
      const state = memberStatus(m, today).state
      if (state === 'active' || state === 'expiring') c.active += 1
      c[state] += 1
    }
    return c
  }, [data.members, today])

  const rows = useMemo(() => {
    const searched = searchMembers(data.members, query)
    return searched
      .filter((m) => matchesFilter(memberStatus(m, today).state, filter))
      .sort((a, b) => {
        const aDue = memberStatus(a, today).state === 'due' ? 0 : 1
        const bDue = memberStatus(b, today).state === 'due' ? 0 : 1
        return aDue - bDue || a.full_name.localeCompare(b.full_name)
      })
  }, [data.members, query, filter, today])

  const viewMember = useMemo(() => data.members.find((m) => m.id === viewId) ?? null, [data.members, viewId])

  const memberPayments = useMemo(
    () =>
      viewMember
        ? data.payments
            .filter((p) => p.member_id === viewMember.id)
            .sort((a, b) => b.paid_on.localeCompare(a.paid_on) || b.id - a.id)
        : [],
    [data.payments, viewMember],
  )

  const memberVisits = useMemo(
    () =>
      viewMember
        ? data.checkins
            .filter((c) => c.member_id === viewMember.id)
            .sort((a, b) => new Date(b.checked_in_at).getTime() - new Date(a.checked_in_at).getTime())
            .slice(0, 8)
        : [],
    [data.checkins, viewMember],
  )

  const openCollect = (memberId: number) => {
    setCollectFor(memberId)
    setCollectOpen(true)
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteMember(deleteTarget.id)
      toast(`${deleteTarget.full_name} and their records were removed`)
      if (viewId === deleteTarget.id) setViewId(null)
      setDeleteTarget(null)
    } catch (e) {
      toast(errorMessage(e), 'error')
    } finally {
      setDeleting(false)
    }
  }

  const quickCheckin = async (member: Member) => {
    setCheckingIn(true)
    try {
      await addCheckin({ member_id: member.id, source: 'front_desk' })
      toast(`${member.full_name} checked in`)
    } catch (e) {
      toast(errorMessage(e), 'error')
    } finally {
      setCheckingIn(false)
    }
  }

  const viewState = viewMember ? memberStatus(viewMember, today) : null
  const viewReceiptPayment = receipt

  return (
    <div className="page">
      <PageHead
        eyebrow="People"
        title={t('Members')}
        subtitle={`${counts.active} active · ${counts.due} with dues · ${counts.inactive} inactive`}
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setAddOpen(true)}>
            <Icon name="plus" size={16} />
            {t('Add member')}
          </button>
        }
      />

      <div className="toolbar">
        <div className="search-box">
          <Icon name="search" size={16} />
          <input
            className="input input-search"
            placeholder="Search by name, phone or email…"
            value={query}
            onChange={(e) => setQuery(e.target.value)}
            aria-label="Search members"
          />
          {query ? (
            <button type="button" className="search-clear" onClick={() => setQuery('')} aria-label="Clear search">
              <Icon name="x" size={14} />
            </button>
          ) : null}
        </div>
        <div className="filter-pills" role="tablist" aria-label="Filter members">
          {FILTERS.map((f) => (
            <button
              key={f.id}
              type="button"
              role="tab"
              aria-selected={filter === f.id}
              className={`filter-pill${filter === f.id ? ' active' : ''}`}
              onClick={() => setFilter(f.id)}
            >
              {t(f.label)}
              <span className="filter-count">{counts[f.id]}</span>
            </button>
          ))}
        </div>
      </div>

      <div className="card table-card">
        {rows.length === 0 ? (
          <EmptyState
            icon="users"
            title={query ? 'No members match your search' : 'No members here yet'}
            text={query ? 'Try a different name or phone number.' : 'Add your first member to start tracking fees, plans and attendance.'}
            action={
              !query ? (
                <button type="button" className="btn btn-primary" onClick={() => setAddOpen(true)}>
                  <Icon name="plus" size={16} />
                  Add member
                </button>
              ) : undefined
            }
          />
        ) : (
          <div className="table-wrap">
            <table className="data-table">
              <thead>
                <tr>
                  <th>Member</th>
                  <th>Plan</th>
                  <th>Status</th>
                  <th>Plan ends</th>
                  <th className="th-right">Actions</th>
                </tr>
              </thead>
              <tbody>
                {rows.map((member) => {
                  const info = memberStatus(member, today)
                  return (
                    <tr key={member.id} className="row-click" onClick={() => setViewId(member.id)}>
                      <td>
                        <div className="cell-person">
                          <Avatar name={member.full_name} size="sm" />
                          <div>
                            <div className="cell-title">{member.full_name}</div>
                            <div className="cell-sub">{formatPhone(member.phone)}</div>
                          </div>
                        </div>
                      </td>
                      <td>
                        <div className="cell-title">{member.plan_name || '—'}</div>
                        <div className="cell-sub">{member.plan_name ? inr(member.plan_amount) : 'No plan'}</div>
                      </td>
                      <td>
                        <Badge tone={STATE_TONE[info.state]}>{statusLabel(info.state, info.daysLate, info.label)}</Badge>
                      </td>
                      <td>
                        <div className="cell-title">{member.plan_end ? fmtDate(member.plan_end) : '—'}</div>
                        <div className="cell-sub">
                          {info.state === 'expiring' && info.daysLeft !== null
                            ? info.daysLeft === 0
                              ? 'Ends today'
                              : `in ${info.daysLeft} days`
                            : info.state === 'due' && info.daysLate > 0
                              ? `${info.daysLate} days ago`
                              : info.state === 'active'
                                ? 'Active plan'
                                : ''}
                        </div>
                      </td>
                      <td onClick={(e) => e.stopPropagation()}>
                        <div className="row-actions">
                          {member.status === 'active' ? (
                            <button
                              type="button"
                              className="btn btn-accent btn-sm"
                              onClick={() => openCollect(member.id)}
                              title="Collect fee"
                            >
                              <Icon name="wallet" size={14} />
                              <span className="hide-sm">Collect</span>
                            </button>
                          ) : null}
                          <a
                            className="icon-btn"
                            href={waLink(
                              member.phone,
                              reminderMessage(settings.reminder_template, settings.gym_name, member, today),
                            )}
                            target="_blank"
                            rel="noreferrer"
                            title="Send WhatsApp reminder"
                            aria-label={`WhatsApp ${member.full_name}`}
                          >
                            <Icon name="chat" size={16} />
                          </a>
                          <button
                            type="button"
                            className="icon-btn"
                            onClick={() => setEditMember(member)}
                            title="Edit member"
                            aria-label={`Edit ${member.full_name}`}
                          >
                            <Icon name="edit" size={16} />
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

      <MemberFormModal open={addOpen} onClose={() => setAddOpen(false)} member={null} />
      <MemberFormModal
        open={editMember !== null}
        onClose={() => setEditMember(null)}
        member={editMember}
        onSaved={(saved) => {
          if (viewId === saved.id) setViewId(saved.id)
        }}
      />

      <CollectFeeModal open={collectOpen} onClose={() => setCollectOpen(false)} memberId={collectFor} />

      <Drawer
        open={viewMember !== null}
        onClose={() => setViewId(null)}
        title={
          viewMember ? (
            <span className="drawer-title-person">
              <Avatar name={viewMember.full_name} />
              <span>
                <span className="drawer-title-name">{viewMember.full_name}</span>
                <span className="drawer-title-sub">{formatPhone(viewMember.phone)}</span>
              </span>
            </span>
          ) : (
            'Member'
          )
        }
        footer={
          viewMember ? (
            <>
              <button type="button" className="btn btn-danger" onClick={() => setDeleteTarget(viewMember)}>
                <Icon name="trash" size={15} />
                Delete
              </button>
              <span className="spacer" />
              <button type="button" className="btn btn-ghost" onClick={() => setEditMember(viewMember)}>
                <Icon name="edit" size={15} />
                Edit
              </button>
              {viewMember.status === 'active' ? (
                <button
                  type="button"
                  className="btn btn-primary"
                  onClick={() => openCollect(viewMember.id)}
                >
                  <Icon name="wallet" size={15} />
                  Collect fee
                </button>
              ) : null}
            </>
          ) : null
        }
      >
        {viewMember && viewState ? (
          <div className="drawer-stack">
            <div className="drawer-hero">
              <div className="drawer-badges">
                <Badge tone={STATE_TONE[viewState.state]}>{statusLabel(viewState.state, viewState.daysLate, viewState.label)}</Badge>
                {viewMember.status === 'inactive' ? <Badge tone="slate">Inactive</Badge> : null}
                {viewState.state === 'due' && viewState.dueAmount > 0 ? (
                  <Badge tone="red">{inr(viewState.dueAmount)} pending</Badge>
                ) : null}
              </div>
              <div className="drawer-quick">
                {viewMember.phone ? (
                  <a
                    className="btn btn-ghost btn-sm"
                    href={waLink(
                      viewMember.phone,
                      reminderMessage(settings.reminder_template, settings.gym_name, viewMember, today),
                    )}
                    target="_blank"
                    rel="noreferrer"
                  >
                    <Icon name="chat" size={14} />
                    WhatsApp reminder
                  </a>
                ) : null}
                <a className="btn btn-ghost btn-sm" href={`tel:+91${viewMember.phone}`}>
                  <Icon name="phone" size={14} />
                  Call
                </a>
                {viewMember.status === 'active' ? (
                  <button
                    type="button"
                    className="btn btn-ghost btn-sm"
                    onClick={() => void quickCheckin(viewMember)}
                    disabled={checkingIn}
                  >
                    <Icon name="checkCircle" size={14} />
                    {checkingIn ? 'Checking in…' : 'Check in now'}
                  </button>
                ) : null}
              </div>
            </div>

            <section className="drawer-section">
              <h3 className="drawer-h3">Membership</h3>
              <div className="mini-card">
                <div className="mini-card-row">
                  <div>
                    <div className="mini-card-title">{viewMember.plan_name || 'No plan set'}</div>
                    <div className="mini-card-sub">
                      {viewMember.plan_start && viewMember.plan_end
                        ? `${fmtDate(viewMember.plan_start)} → ${fmtDate(viewMember.plan_end)}`
                        : 'Assign a plan from Edit'}
                      {viewMember.plan_duration_days ? ` · ${viewMember.plan_duration_days} days` : ''}
                    </div>
                  </div>
                  <div className="mini-card-amount">{viewMember.plan_name ? inr(viewMember.plan_amount) : '—'}</div>
                </div>
              </div>
            </section>

            <section className="drawer-section">
              <h3 className="drawer-h3">Details</h3>
              <dl className="detail-grid">
                <div>
                  <dt>Phone</dt>
                  <dd>{formatPhone(viewMember.phone)}</dd>
                </div>
                <div>
                  <dt>Joined</dt>
                  <dd>{fmtDate(viewMember.join_date)}</dd>
                </div>
                <div>
                  <dt>Email</dt>
                  <dd>{viewMember.email || '—'}</dd>
                </div>
                <div>
                  <dt>Gender</dt>
                  <dd>{viewMember.gender ? viewMember.gender[0].toUpperCase() + viewMember.gender.slice(1) : '—'}</dd>
                </div>
                <div className="detail-wide">
                  <dt>Address</dt>
                  <dd>{viewMember.address || '—'}</dd>
                </div>
                <div className="detail-wide">
                  <dt>Emergency contact</dt>
                  <dd>{viewMember.emergency_contact ? formatPhone(viewMember.emergency_contact) : '—'}</dd>
                </div>
                {viewMember.notes ? (
                  <div className="detail-wide">
                    <dt>Notes</dt>
                    <dd>{viewMember.notes}</dd>
                  </div>
                ) : null}
              </dl>
            </section>

            <section className="drawer-section">
              <h3 className="drawer-h3">
                Payments <span className="drawer-h3-count">{memberPayments.length}</span>
              </h3>
              {memberPayments.length === 0 ? (
                <p className="muted small">No payments recorded yet.</p>
              ) : (
                <ul className="row-list row-list-compact">
                  {memberPayments.map((payment) => (
                    <li key={payment.id} className="list-row">
                      <span className="row-main">
                        <span className="row-title">{inr(payment.amount)}</span>
                        <span className="row-sub">
                          {fmtDate(payment.paid_on)} · {payment.method.toUpperCase()}
                          {payment.receipt_no ? ` · ${payment.receipt_no}` : ''}
                        </span>
                      </span>
                      <button
                        type="button"
                        className="icon-btn"
                        onClick={() => setReceipt(payment)}
                        title="View receipt"
                        aria-label="View receipt"
                      >
                        <Icon name="receipt" size={16} />
                      </button>
                    </li>
                  ))}
                </ul>
              )}
            </section>

            <section className="drawer-section">
              <h3 className="drawer-h3">
                Recent visits <span className="drawer-h3-count">{memberVisits.length}</span>
              </h3>
              {memberVisits.length === 0 ? (
                <p className="muted small">No check-ins yet.</p>
              ) : (
                <ul className="visit-list">
                  {memberVisits.map((visit) => {
                    const day = localDateOf(visit.checked_in_at)
                    const days = diffDays(day, today)
                    return (
                      <li key={visit.id}>
                        <span className="visit-day">
                          {days === 0 ? 'Today' : days === 1 ? 'Yesterday' : fmtDate(day)}
                        </span>
                        <span className="visit-time">
                          {fmtTime(visit.checked_in_at)}
                          {visit.pending ? ' · waiting to sync' : ''}
                        </span>
                      </li>
                    )
                  })}
                </ul>
              )}
            </section>

            <section className="drawer-section">
              <h3 className="drawer-h3">Upcoming</h3>
              <p className="muted small">
                Last visit:{' '}
                {memberVisits[0] ? fmtDateTime(memberVisits[0].checked_in_at) : 'never checked in'}
              </p>
            </section>
          </div>
        ) : null}
      </Drawer>

      <ConfirmModal
        open={deleteTarget !== null}
        title="Delete member?"
        message={
          <>
            <strong>{deleteTarget?.full_name}</strong> and all their payments, check-ins, fitness plans and progress logs will be
            permanently removed. This cannot be undone.
          </>
        }
        confirmLabel="Delete member"
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />

      <ReceiptModal
        open={receipt !== null}
        payment={viewReceiptPayment}
        member={receipt ? data.members.find((m) => m.id === receipt.member_id) ?? null : null}
        settings={settings}
        onClose={() => setReceipt(null)}
      />
    </div>
  )
}
