import { useMemo, useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { useData } from '../data/DataContext'
import { useLanguage } from '../i18n'
import { CollectFeeModal } from '../components/CollectFeeModal'
import { Icon } from '../components/Icon'
import { Avatar, Badge, EmptyState, PageHead, SectionCard } from '../components/ui'
import { dashboardStats, memberStatus, reminderMessage } from '../lib/derive'
import { diffDays, fmtDateShort, fmtTime, inr, localDateOf, todayISO, waLink } from '../lib/format'

export default function Dashboard() {
  const { user } = useAuth()
  const { data } = useData()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const today = todayISO()
  const [collectFor, setCollectFor] = useState<number | null>(null)
  const [collectOpen, setCollectOpen] = useState(false)

  const stats = useMemo(() => dashboardStats(data, today), [data, today])
  const memberMap = useMemo(() => new Map(data.members.map((m) => [m.id, m])), [data.members])
  const isOwner = user?.role === 'owner'
  const firstName = (user?.name || 'there').split(/\s+/)[0]
  const monthName = new Intl.DateTimeFormat('en-IN', { month: 'long', year: 'numeric' }).format(new Date())
  const avgPerMember = stats.activeCount > 0 ? Math.round(stats.expensesMonth / stats.activeCount) : 0

  const openCollect = (memberId: number) => {
    setCollectFor(memberId)
    setCollectOpen(true)
  }

  const checkinsToday = useMemo(
    () =>
      [...data.checkins]
        .filter((c) => localDateOf(c.checked_in_at) === today)
        .sort((a, b) => new Date(b.checked_in_at).getTime() - new Date(a.checked_in_at).getTime()),
    [data.checkins, today],
  )

  const quickActions: {
    label: string
    icon: 'userPlus' | 'wallet' | 'qr' | 'trend' | 'clipboard'
    className: string
    onClick: () => void
  }[] = [
    { label: t('Add member'), icon: 'userPlus', className: 'quick-primary', onClick: () => navigate('/app/members?add=1') },
    {
      label: t('Collect fee'),
      icon: 'wallet',
      className: 'quick-accent',
      onClick: () => {
        setCollectFor(null)
        setCollectOpen(true)
      },
    },
    { label: t('Add check-in'), icon: 'qr', className: 'quick-ghost', onClick: () => navigate('/app/checkins') },
    ...(isOwner
      ? [
          { label: t('Add expense'), icon: 'trend' as const, className: 'quick-ghost', onClick: () => navigate('/app/expenses?add=1') },
          { label: t('New enquiry'), icon: 'clipboard' as const, className: 'quick-ghost', onClick: () => navigate('/app/enquiries?add=1') },
        ]
      : []),
  ]

  return (
    <div className="page">
      <PageHead
        eyebrow={monthName}
        title={`${t('Namaste')}, ${firstName}`}
        subtitle={t('Here is how your gym is doing today.')}
        actions={
          <Link to="/app/members?add=1" className="btn btn-primary">
            <Icon name="plus" size={16} />
            {t('Add member')}
          </Link>
        }
      />

      <section className="hero-card ledger-grid" aria-label="This month's collections">
        <div className="hero-main">
          <div className="hero-eyebrow">Collected this month · {monthName}</div>
          <div className="hero-amount">{inr(stats.collectedMonth)}</div>
          <div className="hero-chips">
            <span className="hero-chip">
              <Icon name="checkCircle" size={14} />
              {stats.receiptsMonth} receipts this month
            </span>
            <span className="hero-chip">
              <Icon name="clock" size={14} />
              {inr(stats.collectedToday)} today
            </span>
          </div>
        </div>
        {isOwner ? (
          <div className="hero-side">
            <div className="hero-mini">
              <span>Expenses this month</span>
              <strong>{inr(stats.expensesMonth)}</strong>
            </div>
            <div className={`hero-mini ${stats.profitMonth < 0 ? 'hero-mini-loss' : 'hero-mini-profit'}`}>
              <span>Profit this month</span>
              <strong>{inr(stats.profitMonth)}</strong>
            </div>
          </div>
        ) : null}
        <div className="hero-photo" aria-hidden="true">
          <img src="/images/gym-weights.jpg" alt="" loading="lazy" />
          <div className="hero-photo-badge">
            <Icon name="dumbbell" size={14} />
            Kaustav Fitness
          </div>
        </div>
      </section>

      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Active members</span>
            <span className="stat-icon">
              <Icon name="users" size={17} />
            </span>
          </div>
          <div className="stat-value">{stats.activeCount}</div>
          <div className="stat-sub">{stats.inactiveCount} inactive</div>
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
            <span className="stat-label">Check-ins today</span>
            <span className="stat-icon">
              <Icon name="qr" size={17} />
            </span>
          </div>
          <div className="stat-value">{stats.checkinsToday}</div>
          <div className="stat-sub">Today</div>
        </div>
        {isOwner ? (
          <div className="stat-card">
            <div className="stat-top">
              <span className="stat-label">Expenses this month</span>
              <span className="stat-icon">
                <Icon name="receipt" size={17} />
              </span>
            </div>
            <div className="stat-value">{inr(stats.expensesMonth)}</div>
            <div className="stat-sub">{inr(avgPerMember)} avg / member</div>
          </div>
        ) : (
          <div className="stat-card">
            <div className="stat-top">
              <span className="stat-label">Expiring in 7 days</span>
              <span className="stat-icon">
                <Icon name="clock" size={17} />
              </span>
            </div>
            <div className="stat-value">{stats.expiring.length}</div>
            <div className="stat-sub">Next 7 days</div>
          </div>
        )}
      </div>

      <h2 className="block-title">Quick actions</h2>
      <div className="quick-grid">
        {quickActions.map((action) => (
          <button key={action.label} type="button" className={`quick-btn ${action.className}`} onClick={action.onClick}>
            <Icon name={action.icon} size={18} />
            {action.label}
          </button>
        ))}
      </div>

      <div className="two-col">
        <SectionCard
          icon="alertCircle"
          title="Fee dues"
          subtitle={`${stats.dues.length} pending · ${inr(stats.duesTotal)}`}
          action={
            <Link to="/app/members?filter=due" className="text-link">
              View all <Icon name="arrowRight" size={14} />
            </Link>
          }
        >
          {stats.dues.length === 0 ? (
            <EmptyState icon="checkCircle" title="No pending fees" text="Every active member is paid up." />
          ) : (
            <ul className="row-list">
              {stats.dues.slice(0, 4).map((member) => {
                const info = memberStatus(member, today)
                return (
                  <li key={member.id}>
                    <button type="button" className="list-row list-row-btn" onClick={() => openCollect(member.id)}>
                      <Avatar name={member.full_name} size="sm" />
                      <span className="row-main">
                        <span className="row-title">{member.full_name}</span>
                        <span className="row-sub">
                          {member.plan_name || 'No plan'} · {member.plan_end ? fmtDateShort(member.plan_end) : '—'} ·{' '}
                          {info.daysLate > 0 ? `${info.daysLate}d late` : 'due'}
                        </span>
                      </span>
                      <span className="row-end row-amount-danger">{inr(info.dueAmount)}</span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </SectionCard>

        <SectionCard
          icon="calendar"
          title="Expiring soon"
          subtitle="Next 7 days"
          action={
            <Link to="/app/members?filter=expiring" className="text-link">
              View all <Icon name="arrowRight" size={14} />
            </Link>
          }
        >
          {stats.expiring.length === 0 ? (
            <EmptyState
              icon="calendar"
              title="Nothing expiring this week"
              text="Plans ending in the next 7 days will show up here."
            />
          ) : (
            <ul className="row-list">
              {stats.expiring.slice(0, 4).map((member) => {
                const info = memberStatus(member, today)
                return (
                  <li key={member.id}>
                    <button type="button" className="list-row list-row-btn" onClick={() => openCollect(member.id)}>
                      <Avatar name={member.full_name} size="sm" />
                      <span className="row-main">
                        <span className="row-title">{member.full_name}</span>
                        <span className="row-sub">
                          {member.plan_name || 'Plan'} · ends {fmtDateShort(member.plan_end)}
                        </span>
                      </span>
                      <Badge tone="amber">{info.daysLeft === 0 ? 'Ends today' : `${info.daysLeft}d left`}</Badge>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </SectionCard>
      </div>

      <div className="two-col">
        {isOwner ? (
          <SectionCard
            icon="chat"
            title="Follow-ups due"
            subtitle="Enquiries waiting for a call or visit"
            action={
              <Link to="/app/enquiries" className="text-link">
                View all <Icon name="arrowRight" size={14} />
              </Link>
            }
          >
            {stats.followUps.length === 0 ? (
              <EmptyState
                icon="chat"
                title="No follow-ups due"
                text="New enquiries with today's follow-up date appear here."
              />
            ) : (
              <ul className="row-list">
                {stats.followUps.slice(0, 4).map((enquiry) => {
                  const late = enquiry.follow_up_on ? diffDays(enquiry.follow_up_on, today) : 0
                  return (
                    <li key={enquiry.id} className="list-row">
                      <Avatar name={enquiry.name} size="sm" />
                      <span className="row-main">
                        <span className="row-title">{enquiry.name}</span>
                        <span className="row-sub">
                          {enquiry.interest} · {late > 0 ? `follow-up overdue by ${late}d` : 'follow up today'}
                        </span>
                      </span>
                      <a
                        className="btn btn-ghost btn-sm"
                        href={waLink(
                          enquiry.phone,
                          `Namaste ${enquiry.name}, this is ${data.settings.gym_name}. Thank you for your interest in ${enquiry.interest.toLowerCase()}. When would you like to visit for a free trial?`,
                        )}
                        target="_blank"
                        rel="noreferrer"
                      >
                        <Icon name="chat" size={14} />
                        WhatsApp
                      </a>
                    </li>
                  )
                })}
              </ul>
            )}
          </SectionCard>
        ) : (
          <SectionCard
            icon="users"
            title="Members we miss"
            subtitle="No check-in for 10+ days"
            action={
              <Link to="/app/checkins" className="text-link">
                Check-ins <Icon name="arrowRight" size={14} />
              </Link>
            }
          >
            {stats.absent.length === 0 ? (
              <EmptyState
                icon="checkCircle"
                title="Everyone is showing up"
                text="No active member has been away for 10 days or more."
              />
            ) : (
              <ul className="row-list">
                {stats.absent.slice(0, 4).map((row) => (
                  <li key={row.member.id} className="list-row">
                    <Avatar name={row.member.full_name} size="sm" />
                    <span className="row-main">
                      <span className="row-title">{row.member.full_name}</span>
                      <span className="row-sub">
                        {row.daysAway}d since last visit ({fmtDateShort(row.lastSeen)})
                      </span>
                    </span>
                    <a
                      className="btn btn-ghost btn-sm"
                      href={waLink(
                        row.member.phone,
                        reminderMessage(data.settings.reminder_template, data.settings.gym_name, row.member, today),
                      )}
                      target="_blank"
                      rel="noreferrer"
                    >
                      <Icon name="chat" size={14} />
                      Nudge
                    </a>
                  </li>
                ))}
              </ul>
            )}
          </SectionCard>
        )}

        <SectionCard
          icon="qr"
          title="Check-ins today"
          subtitle={`${checkinsToday.length} ${checkinsToday.length === 1 ? 'visit' : 'visits'} so far`}
          action={
            <Link to="/app/checkins" className="text-link">
              Open check-ins <Icon name="arrowRight" size={14} />
            </Link>
          }
        >
          {checkinsToday.length === 0 ? (
            <EmptyState icon="qr" title="No check-ins yet" text="Mark the first member in as they walk in." />
          ) : (
            <ul className="row-list">
              {checkinsToday.slice(0, 5).map((checkin) => {
                const member = memberMap.get(checkin.member_id)
                return (
                  <li key={checkin.id} className="list-row">
                    <Avatar name={member?.full_name || '?'} size="sm" />
                    <span className="row-main">
                      <span className="row-title">{member?.full_name || 'Member'}</span>
                      <span className="row-sub">
                        {fmtTime(checkin.checked_in_at)} ·{' '}
                        {checkin.source === 'self' ? 'Self check-in' : checkin.source === 'kiosk' ? 'Kiosk' : 'Front desk'}
                      </span>
                    </span>
                    {checkin.pending ? <Badge tone="amber">Waiting to sync</Badge> : <Badge tone="green">Checked in</Badge>}
                  </li>
                )
              })}
            </ul>
          )}
        </SectionCard>
      </div>

      <CollectFeeModal open={collectOpen} onClose={() => setCollectOpen(false)} memberId={collectFor} />
    </div>
  )
}
