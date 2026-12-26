import { useMemo, useState } from 'react'
import { useData } from '../data/DataContext'
import { useLanguage } from '../i18n'
import { Icon } from '../components/Icon'
import { useToast } from '../components/Toast'
import { Avatar, Badge, ConfirmModal, EmptyState, PageHead, SectionCard } from '../components/ui'
import { lastCheckinMap } from '../lib/derive'
import { addDays, diffDays, fmtDate, fmtDateShort, fmtTime, localDateOf, parseISODate, todayISO } from '../lib/format'
import { errorMessage } from '../lib/store/store'
import type { Checkin, Member } from '../lib/types'

function sourceLabel(source: Checkin['source']): string {
  if (source === 'self') return 'Self check-in'
  if (source === 'kiosk') return 'Kiosk'
  return 'Front desk'
}

export default function Checkins() {
  const { data, addCheckin, deleteCheckin } = useData()
  const { t } = useLanguage()
  const { toast } = useToast()
  const today = todayISO()
  const [query, setQuery] = useState('')
  const [busyId, setBusyId] = useState<number | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<Checkin | null>(null)
  const [deleting, setDeleting] = useState(false)

  const memberMap = useMemo(() => new Map(data.members.map((m) => [m.id, m])), [data.members])

  const todayLog = useMemo(
    () =>
      data.checkins
        .filter((c) => localDateOf(c.checked_in_at) === today)
        .sort((a, b) => new Date(b.checked_in_at).getTime() - new Date(a.checked_in_at).getTime()),
    [data.checkins, today],
  )

  const checkedTodayIds = useMemo(() => new Set(todayLog.map((c) => c.member_id)), [todayLog])
  const lastMap = useMemo(() => lastCheckinMap(data.checkins), [data.checkins])

  const activeMembers = useMemo(() => {
    const q = query.trim().toLowerCase()
    const digits = q.replace(/\D/g, '')
    return data.members
      .filter((m) => m.status === 'active')
      .filter((m) => !q || m.full_name.toLowerCase().includes(q) || (digits && m.phone.includes(digits)))
      .sort((a, b) => {
        const ac = checkedTodayIds.has(a.id) ? 1 : 0
        const bc = checkedTodayIds.has(b.id) ? 1 : 0
        return ac - bc || a.full_name.localeCompare(b.full_name)
      })
  }, [data.members, query, checkedTodayIds])

  const week = useMemo(() => {
    const days: { date: string; count: number; names: string[]; isToday: boolean }[] = []
    for (let i = 6; i >= 0; i -= 1) {
      const date = addDays(today, -i)
      const rows = data.checkins.filter((c) => localDateOf(c.checked_in_at) === date)
      days.push({
        date,
        count: rows.length,
        names: rows.map((c) => memberMap.get(c.member_id)?.full_name || 'Member'),
        isToday: date === today,
      })
    }
    return days
  }, [data.checkins, memberMap, today])

  const weekMax = Math.max(1, ...week.map((d) => d.count))
  const weekTotal = week.reduce((sum, d) => sum + d.count, 0)

  const checkIn = async (member: Member) => {
    setBusyId(member.id)
    try {
      const saved = await addCheckin({ member_id: member.id, source: 'front_desk' })
      toast(saved.pending ? `${member.full_name} queued — will sync when you're back online` : `${member.full_name} checked in`)
    } catch (e) {
      toast(errorMessage(e), 'error')
    } finally {
      setBusyId(null)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteCheckin(deleteTarget.id)
      toast('Check-in removed')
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
        eyebrow="Attendance"
        title={t('Check-ins')}
        subtitle="Mark visits at the front desk. Queued check-ins sync automatically when the network returns."
      />

      <div className="stat-grid stat-grid-3">
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Check-ins today</span>
            <span className="stat-icon">
              <Icon name="qr" size={17} />
            </span>
          </div>
          <div className="stat-value">{todayLog.length}</div>
          <div className="stat-sub">
            {checkedTodayIds.size} {checkedTodayIds.size === 1 ? 'member' : 'members'} visited
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Last 7 days</span>
            <span className="stat-icon">
              <Icon name="chart" size={17} />
            </span>
          </div>
          <div className="stat-value">{weekTotal}</div>
          <div className="stat-sub">Total visits</div>
        </div>
        <div className="stat-card stat-card-sun">
          <div className="stat-top">
            <span className="stat-label">Active members</span>
            <span className="stat-icon">
              <Icon name="users" size={17} />
            </span>
          </div>
          <div className="stat-value">{data.members.filter((m) => m.status === 'active').length}</div>
          <div className="stat-sub">Eligible to check in</div>
        </div>
      </div>

      <div className="checkin-layout">
        <SectionCard icon="userPlus" title="Mark a check-in" subtitle="Tap Check in as members arrive">
          <div className="search-box search-box-inline">
            <Icon name="search" size={16} />
            <input
              className="input input-search"
              placeholder="Search active members…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search active members"
            />
          </div>
          {activeMembers.length === 0 ? (
            <EmptyState
              icon="users"
              title={query ? 'No active member matches' : 'No active members yet'}
              text={query ? 'Try another name or phone number.' : 'Add members first and they will appear here.'}
            />
          ) : (
            <ul className="checkin-list">
              {activeMembers.slice(0, 40).map((member) => {
                const done = checkedTodayIds.has(member.id)
                const lastTs = lastMap.get(member.id)
                const lastDay = lastTs ? localDateOf(lastTs) : null
                const away = lastDay ? diffDays(lastDay, today) : null
                return (
                  <li key={member.id}>
                    <Avatar name={member.full_name} size="sm" />
                    <span className="row-main">
                      <span className="row-title">{member.full_name}</span>
                      <span className="row-sub">
                        {member.plan_name || 'No plan'} ·{' '}
                        {lastTs
                          ? `last visit ${away === 0 ? 'today' : away === 1 ? 'yesterday' : `${away}d ago`}`
                          : 'first visit'}
                      </span>
                    </span>
                    {done ? (
                      <Badge tone="green">Checked in</Badge>
                    ) : (
                      <button
                        type="button"
                        className="btn btn-accent btn-sm"
                        onClick={() => void checkIn(member)}
                        disabled={busyId === member.id}
                      >
                        <Icon name="check" size={14} />
                        {busyId === member.id ? 'Saving…' : 'Check in'}
                      </button>
                    )}
                  </li>
                )
              })}
            </ul>
          )}
        </SectionCard>

        <div className="checkin-side">
          <SectionCard
            icon="qr"
            title="Today's log"
            subtitle={`${fmtDate(today)} · ${todayLog.length} ${todayLog.length === 1 ? 'visit' : 'visits'}`}
          >
            {todayLog.length === 0 ? (
              <EmptyState icon="qr" title="No check-ins yet today" text="Mark members in as they arrive." />
            ) : (
              <ul className="row-list">
                {todayLog.map((checkin) => {
                  const member = memberMap.get(checkin.member_id)
                  return (
                    <li key={checkin.id} className="list-row">
                      <span className="time-chip">{fmtTime(checkin.checked_in_at)}</span>
                      <span className="row-main">
                        <span className="row-title">{member?.full_name || 'Member'}</span>
                        <span className="row-sub">{sourceLabel(checkin.source)}</span>
                      </span>
                      {checkin.pending ? <Badge tone="amber">Waiting to sync</Badge> : null}
                      {!checkin.pending ? (
                        <button
                          type="button"
                          className="icon-btn icon-btn-danger"
                          onClick={() => setDeleteTarget(checkin)}
                          title="Remove check-in"
                          aria-label="Remove check-in"
                        >
                          <Icon name="trash" size={15} />
                        </button>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            )}
          </SectionCard>

          <SectionCard icon="chart" title="Last 7 days" subtitle="Daily footfall">
            <ul className="week-list">
              {week.map((day) => (
                <li key={day.date}>
                  <span className={`week-day${day.isToday ? ' today' : ''}`}>
                    {day.isToday ? 'Today' : new Intl.DateTimeFormat('en-IN', { weekday: 'short' }).format(parseISODate(day.date))}
                    <span className="week-date">{fmtDateShort(day.date)}</span>
                  </span>
                  <span className="week-bar-track">
                    <span className="week-bar" style={{ width: `${day.count === 0 ? 0 : Math.max(8, (day.count / weekMax) * 100)}%` }} />
                  </span>
                  <span className="week-count">{day.count}</span>
                  <span className="week-names">
                    {day.count === 0 ? 'No visits' : day.names.slice(0, 3).join(', ') + (day.names.length > 3 ? ` +${day.names.length - 3}` : '')}
                  </span>
                </li>
              ))}
            </ul>
          </SectionCard>
        </div>
      </div>

      <ConfirmModal
        open={deleteTarget !== null}
        title="Remove this check-in?"
        message={
          <>
            {deleteTarget ? `${memberMap.get(deleteTarget.member_id)?.full_name || 'This member'}'s` : 'This'} check-in at{' '}
            {deleteTarget ? fmtTime(deleteTarget.checked_in_at) : ''} will be removed from today&apos;s log.
          </>
        }
        confirmLabel="Remove check-in"
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />
      <p className="sr-only">{t('Check-ins')}</p>
    </div>
  )
}
