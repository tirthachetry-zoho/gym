import { useMemo } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { useData } from '../data/DataContext'
import { useLanguage } from '../i18n'
import { Icon } from '../components/Icon'
import { UpiQrModal } from '../components/UpiQrModal'
import { Badge, EmptyState, PageHead, SectionCard } from '../components/ui'
import { useState } from 'react'
import { memberStatus } from '../lib/derive'
import { fmtDate, fmtDateShort, inr, localDateOf, todayISO } from '../lib/format'
import type { Member } from '../lib/types'

function excerpt(text: string, max = 230): string {
  const clean = text.replace(/\r/g, '').trim()
  if (clean.length <= max) return clean
  return `${clean.slice(0, max).trimEnd()}…`
}

export default function MemberHome() {
  const { user } = useAuth()
  const { data } = useData()
  const { t } = useLanguage()
  const navigate = useNavigate()
  const today = todayISO()
  const [qrOpen, setQrOpen] = useState(false)

  const member = useMemo<Member | null>(() => {
    if (!data.members.length) return null
    return data.members.find((m) => m.id === user?.memberId) ?? data.members[0]
  }, [data.members, user?.memberId])

  const payments = useMemo(
    () => (member ? data.payments.filter((p) => p.member_id === member.id) : []),
    [data.payments, member],
  )
  const workouts = useMemo(
    () => (member ? data.assignments.filter((a) => a.member_id === member.id && a.kind === 'workout') : []),
    [data.assignments, member],
  )
  const diets = useMemo(
    () => (member ? data.assignments.filter((a) => a.member_id === member.id && a.kind === 'diet') : []),
    [data.assignments, member],
  )
  const progress = useMemo(
    () =>
      member
        ? data.progress
            .filter((p) => p.member_id === member.id)
            .sort((a, b) => b.logged_on.localeCompare(a.logged_on) || b.id - a.id)
        : [],
    [data.progress, member],
  )
  const checkins = useMemo(
    () =>
      member
        ? data.checkins
            .filter((c) => c.member_id === member.id)
            .sort((a, b) => new Date(b.checked_in_at).getTime() - new Date(a.checked_in_at).getTime())
        : [],
    [data.checkins, member],
  )

  const firstName = (member?.full_name || user?.name || 'there').split(/\s+/)[0]
  const info = member ? memberStatus(member, today) : null
  const totalPaid = payments.reduce((sum, p) => sum + p.amount, 0)
  const checkedInToday = checkins.some((c) => localDateOf(c.checked_in_at) === today)
  const latest = progress[0]

  if (!member || !info) {
    return (
      <div className="page">
        <PageHead
          eyebrow={data.settings.gym_name}
          title={`${t('Namaste')}, ${firstName}!`}
          subtitle={t('Your plan, payments, workouts and progress in one place.')}
        />
        <div className="card">
          <EmptyState
            icon="user"
            title="Your account isn't linked to a member record yet"
            text="Ask the gym owner to link your account under Settings → Team & access. Once linked, your plan, fees, workouts and progress will show here."
          />
        </div>
      </div>
    )
  }

  const dueNow = info.dueAmount > 0 ? info.dueAmount : 0
  const planPaid = totalPaid > 0
  const balanceRatio = member.plan_amount > 0 ? Math.min(1, totalPaid / member.plan_amount) : 0

  return (
    <div className="page">
      <PageHead
        eyebrow={`${data.settings.gym_name} · ${data.settings.address || 'Assam'}`}
        title={`${t('Namaste')}, ${firstName}!`}
        subtitle={t('Your plan, payments, workouts and progress in one place.')}
        actions={
          <Link to="/app/my-checkin" className="btn btn-primary">
            <Icon name="qr" size={16} />
            {checkedInToday ? t('Checked in today') : t("Mark today's attendance")}
          </Link>
        }
      />

      <div className="page-photo-banner" aria-hidden="true">
        <img src="/images/gym-training.jpg" alt="" loading="lazy" />
        <div className="page-photo-banner-overlay">
          <span>Train. Track. Improve.</span>
          <strong>Your fitness journey at Kaustav Fitness</strong>
        </div>
      </div>

      <div className="member-home-grid">
        <section className="card card-pad balance-card" aria-label="Fees summary">
          <div className="balance-head">
            <div>
              <div className="eyebrow">Balance due</div>
              <div className={`balance-amount${dueNow > 0 ? ' balance-due' : ''}`}>{inr(dueNow)}</div>
            </div>
            <span className={`balance-icon${dueNow > 0 ? ' balance-icon-due' : ''}`}>
              <Icon name={dueNow > 0 ? 'alertCircle' : 'checkCircle'} size={21} />
            </span>
          </div>

          <div className={`balance-pill${dueNow > 0 ? ' balance-pill-due' : ''}`}>
            <strong>{dueNow > 0 ? 'Payment pending' : 'Paid'}</strong>
            <span>{dueNow > 0 ? 'Please clear your dues at the front desk or via UPI.' : 'No balance due'}</span>
          </div>

          <div className="balance-split">
            <div>
              <div className="eyebrow">Total</div>
              <strong>{inr(totalPaid)}</strong>
            </div>
            <div>
              <div className="eyebrow">Paid</div>
              <strong>{inr(totalPaid)}</strong>
            </div>
            <div>
              <div className="eyebrow">Balance</div>
              <strong className={dueNow > 0 ? 'text-danger' : ''}>{inr(dueNow)}</strong>
            </div>
          </div>
          <div className="progress-track progress-track-lg" aria-hidden="true">
            <div className="progress-fill" style={{ width: `${planPaid ? Math.max(6, balanceRatio * 100) : 0}%` }} />
          </div>

          <div className="balance-foot">
            <span className="muted small">
              {payments.length > 0
                ? `Last payment ${fmtDateShort(payments.slice().sort((a, b) => b.paid_on.localeCompare(a.paid_on))[0].paid_on)}`
                : 'No payments recorded yet'}
            </span>
            <Link to="/app/payments" className="text-link">
              Payment history <Icon name="arrowRight" size={14} />
            </Link>
          </div>
        </section>

        <section className="card card-pad plan-summary-card" aria-label="My plan">
          <div className="plan-summary-head">
            <div>
              <div className="eyebrow">My plan</div>
              <div className="plan-summary-name">{member.plan_name || 'No plan set'}</div>
              {member.plan_duration_days ? (
                <div className="muted small">{member.plan_duration_days} days of full gym access</div>
              ) : null}
            </div>
            <Badge
              tone={
                info.state === 'active'
                  ? 'green'
                  : info.state === 'expiring'
                    ? 'amber'
                    : info.state === 'due'
                      ? 'red'
                      : 'slate'
              }
            >
              {info.state === 'active'
                ? 'Active'
                : info.state === 'expiring'
                  ? info.daysLeft === 0
                    ? 'Ends today'
                    : `Renews in ${info.daysLeft} days`
                  : info.state === 'due'
                    ? info.daysLate > 0
                      ? `${info.daysLate} days late`
                      : 'Fees due'
                    : 'Inactive'}
            </Badge>
          </div>

          <dl className="plan-summary-rows">
            <div>
              <dt>Plan start date</dt>
              <dd>{member.plan_start ? fmtDate(member.plan_start) : '—'}</dd>
            </div>
            <div>
              <dt>Ends</dt>
              <dd>{member.plan_end ? fmtDate(member.plan_end) : '—'}</dd>
            </div>
            <div>
              <dt>Plan</dt>
              <dd>{member.plan_name ? inr(member.plan_amount) : '—'}</dd>
            </div>
            <div>
              <dt>Joined on</dt>
              <dd>{fmtDate(member.join_date)}</dd>
            </div>
          </dl>

          <div className="plan-summary-foot">
            <span className="muted small">Pay easily using UPI</span>
            <button type="button" className="btn btn-accent btn-sm" onClick={() => setQrOpen(true)}>
              <Icon name="qr" size={14} />
              Pay via UPI
            </button>
          </div>
        </section>
      </div>

      <div className="two-col">
        <SectionCard
          icon="dumbbell"
          title="Workouts"
          subtitle="Your assigned plans and gym templates"
          action={
            <Link to="/app/fitness" className="text-link">
              Open <Icon name="arrowRight" size={14} />
            </Link>
          }
        >
          {workouts.length === 0 ? (
            <EmptyState
              icon="dumbbell"
              title="No workout assigned yet"
              text="Your trainer will add a workout plan here soon. You can peek at it any time from Fitness."
            />
          ) : (
            <div className="assignment-list">
              {workouts.slice(0, 3).map((w) => (
                <article key={w.id} className="assignment-card assignment-workout">
                  <div className="assignment-head">
                    <span className="assignment-icon">
                      <Icon name="dumbbell" size={16} />
                    </span>
                    <div className="assignment-title-wrap">
                      <div className="assignment-title">{w.title}</div>
                      <div className="assignment-date">
                        Workout{w.created_at ? ` · added ${fmtDate(w.created_at.slice(0, 10))}` : ''}
                      </div>
                    </div>
                    <Badge tone="green">For you</Badge>
                  </div>
                  <div className="assignment-content assignment-content-clip">{excerpt(w.content)}</div>
                </article>
              ))}
            </div>
          )}
        </SectionCard>

        <SectionCard
          icon="activity"
          title="Diet charts"
          subtitle="Meal guidance from your gym"
          action={
            <Link to="/app/fitness" className="text-link">
              Open <Icon name="arrowRight" size={14} />
            </Link>
          }
        >
          {diets.length === 0 ? (
            <EmptyState
              icon="activity"
              title="No diet chart assigned yet"
              text="Your trainer will add a diet chart here soon. You can view it any time from Fitness."
            />
          ) : (
            <div className="assignment-list">
              {diets.slice(0, 3).map((d) => (
                <article key={d.id} className="assignment-card assignment-diet">
                  <div className="assignment-head">
                    <span className="assignment-icon">
                      <Icon name="activity" size={16} />
                    </span>
                    <div className="assignment-title-wrap">
                      <div className="assignment-title">{d.title}</div>
                      <div className="assignment-date">
                        Diet chart{d.created_at ? ` · added ${fmtDate(d.created_at.slice(0, 10))}` : ''}
                      </div>
                    </div>
                    <Badge tone="amber">For you</Badge>
                  </div>
                  <div className="assignment-content assignment-content-clip">{excerpt(d.content, 120)}</div>
                </article>
              ))}
            </div>
          )}
        </SectionCard>
      </div>

      <div className="two-col">
        <SectionCard
          icon="chart"
          title="Progress"
          subtitle={
            progress.length === 0
              ? 'Weight, waist and body fat over time'
              : `${progress.length} ${progress.length === 1 ? 'measurement' : 'measurements'} logged`
          }
          action={
            <Link to="/app/fitness" className="text-link">
              {t('Log measurement')} <Icon name="arrowRight" size={14} />
            </Link>
          }
        >
          {latest ? (
            <div className="progress-mini-grid">
              <div className="progress-mini">
                <span className="eyebrow">Latest weight</span>
                <strong>{latest.weight_kg != null ? `${latest.weight_kg} kg` : '—'}</strong>
                <span className="muted small">{fmtDate(latest.logged_on)}</span>
              </div>
              <div className="progress-mini">
                <span className="eyebrow">Waist</span>
                <strong>{latest.waist_cm != null ? `${latest.waist_cm} cm` : '—'}</strong>
                <span className="muted small">{progress.filter((p) => p.waist_cm != null).length} logs</span>
              </div>
              <div className="progress-mini">
                <span className="eyebrow">Body fat</span>
                <strong>{latest.body_fat_pct != null ? `${latest.body_fat_pct}%` : '—'}</strong>
                <span className="muted small">{progress.filter((p) => p.body_fat_pct != null).length} logs</span>
              </div>
            </div>
          ) : (
            <EmptyState
              icon="chart"
              title="No measurements yet"
              text="Log your weight, waist or body fat from Fitness to start tracking your progress."
              action={
                <button type="button" className="btn btn-primary btn-sm" onClick={() => navigate('/app/fitness')}>
                  <Icon name="plus" size={14} />
                  Open Fitness
                </button>
              }
            />
          )}
        </SectionCard>

        <SectionCard
          icon="qr"
          title="Attendance"
          subtitle={
            checkedInToday
              ? "You're checked in today"
              : checkins.length > 0
                ? `Last visit ${fmtDateShort(localDateOf(checkins[0].checked_in_at))}`
                : 'No visits yet'
          }
          action={
            <Link to="/app/my-checkin" className="text-link">
              My check-in <Icon name="arrowRight" size={14} />
            </Link>
          }
        >
          <div className="member-attendance">
            <div className="stat-value">{checkins.filter((c) => !c.pending).length}</div>
            <div className="muted small">total visits since you joined</div>
            <button
              type="button"
              className={`btn ${checkedInToday ? 'btn-ghost' : 'btn-accent'}`}
              onClick={() => navigate('/app/my-checkin')}
            >
              <Icon name={checkedInToday ? 'checkCircle' : 'qr'} size={16} />
              {checkedInToday ? 'View today’s check-in' : t('Check in now')}
            </button>
          </div>
        </SectionCard>
      </div>

      <UpiQrModal open={qrOpen} onClose={() => setQrOpen(false)} memberId={member.id} lockMember />
    </div>
  )
}
