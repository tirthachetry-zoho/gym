import { useMemo, useState } from 'react'
import { Link } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { useData } from '../data/DataContext'
import { useLanguage } from '../i18n'
import { Icon } from '../components/Icon'
import { useToast } from '../components/Toast'
import { Badge, EmptyState, PageHead, SectionCard } from '../components/ui'
import { addDays, fmtDate, fmtDateShort, fmtDateTime, fmtTime, localDateOf, parseISODate, todayISO } from '../lib/format'
import { errorMessage } from '../lib/store/store'
import type { Member } from '../lib/types'

export default function MemberCheckin() {
  const { user } = useAuth()
  const { data, addCheckin, online, pendingCheckins } = useData()
  const { t } = useLanguage()
  const { toast } = useToast()
  const today = todayISO()
  const [busy, setBusy] = useState(false)

  const member = useMemo<Member | null>(() => {
    if (!data.members.length) return null
    return data.members.find((m) => m.id === user?.memberId) ?? data.members[0]
  }, [data.members, user?.memberId])

  const myVisits = useMemo(
    () =>
      member
        ? data.checkins
            .filter((c) => c.member_id === member.id)
            .sort((a, b) => new Date(b.checked_in_at).getTime() - new Date(a.checked_in_at).getTime())
        : [],
    [data.checkins, member],
  )

  const todayVisits = myVisits.filter((v) => localDateOf(v.checked_in_at) === today)
  const checkedInToday = todayVisits.length > 0
  const lastVisit = myVisits[0] ?? null

  const week = useMemo(() => {
    return Array.from({ length: 7 }, (_, i) => {
      const date = addDays(today, i - 6)
      const count = myVisits.filter((v) => localDateOf(v.checked_in_at) === date).length
      return {
        date,
        count,
        label: new Intl.DateTimeFormat('en-IN', { weekday: 'narrow' }).format(parseISODate(date)),
        isToday: date === today,
      }
    })
  }, [myVisits, today])

  if (!member) {
    return (
      <div className="page">
        <PageHead eyebrow="Attendance" title={t('My check-in')} subtitle="Mark your visit when you reach the gym." />
        <div className="card">
          <EmptyState
            icon="qr"
            title="Your account isn't linked to a member record yet"
            text="Ask the gym owner to link your account under Settings → Team & access. After that you can check yourself in here."
          />
        </div>
      </div>
    )
  }

  const checkIn = async () => {
    setBusy(true)
    try {
      const saved = await addCheckin({ member_id: member.id, source: 'self' })
      toast(saved.pending ? "Saved offline — your check-in will sync automatically." : "You're checked in. Have a great workout!")
    } catch (e) {
      toast(errorMessage(e), 'error')
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="page">
      <PageHead
        eyebrow="Attendance"
        title={t('My check-in')}
        subtitle="Tap the button when you arrive at the gym. It works even without the internet."
      />

      <div className={`checkin-hero ledger-grid${checkedInToday ? ' checkin-hero-done' : ''}`}>
        <div className="checkin-hero-text">
          <div className="hero-eyebrow">{fmtDate(today)}</div>
          <div className="checkin-hero-title">
            {checkedInToday ? "You're in today" : 'Ready to train?'}
          </div>
          <p className="checkin-hero-sub">
            {checkedInToday
              ? `Checked in at ${fmtTime(todayVisits[0].checked_in_at)}${todayVisits[0].pending ? ' · waiting to sync' : ''}. See you on the floor!`
              : 'Mark your attendance and start your session.'}
          </p>
        </div>
        <div className="checkin-hero-action">
          {checkedInToday ? (
            <span className="checkin-done-badge">
              <Icon name="checkCircle" size={20} />
              Checked in
            </span>
          ) : (
            <button type="button" className="btn btn-accent btn-xl" onClick={() => void checkIn()} disabled={busy}>
              <Icon name="checkCircle" size={20} />
              {busy ? 'Checking in…' : t('Check in now')}
            </button>
          )}
        </div>
      </div>

      {!online ? (
        <div className="banner banner-warn banner-inline" role="status">
          <Icon name="wifiOff" size={16} />
          <span>
            You&apos;re offline. Your check-in will be saved on this device and synced automatically when you&apos;re back
            online.{pendingCheckins > 0 ? ` (${pendingCheckins} waiting)` : ''}
          </span>
        </div>
      ) : null}

      <div className="stat-grid stat-grid-3">
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">This week</span>
            <span className="stat-icon">
              <Icon name="activity" size={17} />
            </span>
          </div>
          <div className="stat-value">{week.reduce((sum, d) => sum + d.count, 0)}</div>
          <div className="week-dots" aria-hidden="true">
            {week.map((day) => (
              <span
                key={day.date}
                className={`week-dot${day.count > 0 ? ' filled' : ''}${day.isToday ? ' today' : ''}`}
                title={`${fmtDateShort(day.date)}: ${day.count} visit${day.count === 1 ? '' : 's'}`}
              >
                {day.label}
              </span>
            ))}
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Total visits</span>
            <span className="stat-icon">
              <Icon name="qr" size={17} />
            </span>
          </div>
          <div className="stat-value">{myVisits.filter((v) => !v.pending).length}</div>
          <div className="stat-sub">Since you joined</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Last visit</span>
            <span className="stat-icon">
              <Icon name="clock" size={17} />
            </span>
          </div>
          <div className="stat-value stat-value-sm">{lastVisit ? (localDateOf(lastVisit.checked_in_at) === today ? 'Today' : fmtDateShort(localDateOf(lastVisit.checked_in_at))) : '—'}</div>
          <div className="stat-sub">{lastVisit ? fmtTime(lastVisit.checked_in_at) : 'No visits yet'}</div>
        </div>
      </div>

      <SectionCard
        icon="calendar"
        title="Recent visits"
        subtitle="Your last 10 check-ins"
        action={
          <Link to="/app/fitness" className="text-link">
            My fitness plan <Icon name="arrowRight" size={14} />
          </Link>
        }
      >
        {myVisits.length === 0 ? (
          <EmptyState icon="qr" title="No check-ins yet" text="Tap “Check in now” when you reach the gym." />
        ) : (
          <ul className="row-list">
            {myVisits.slice(0, 10).map((visit) => {
              const day = localDateOf(visit.checked_in_at)
              return (
                <li key={visit.id} className="list-row">
                  <span className="time-chip">{fmtTime(visit.checked_in_at)}</span>
                  <span className="row-main">
                    <span className="row-title">{day === today ? 'Today' : fmtDate(day)}</span>
                    <span className="row-sub">{fmtDateTime(visit.checked_in_at)}</span>
                  </span>
                  {visit.pending ? (
                    <Badge tone="amber">Waiting to sync</Badge>
                  ) : (
                    <Badge tone={visit.source === 'self' ? 'sky' : 'green'}>
                      {visit.source === 'self' ? 'Self check-in' : visit.source === 'kiosk' ? 'Kiosk' : 'Front desk'}
                    </Badge>
                  )}
                </li>
              )
            })}
          </ul>
        )}
      </SectionCard>
    </div>
  )
}
