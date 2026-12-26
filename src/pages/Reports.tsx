import { useMemo, useState } from 'react'
import { useData } from '../data/DataContext'
import { useLanguage } from '../i18n'
import { Icon } from '../components/Icon'
import { useToast } from '../components/Toast'
import { Badge, EmptyState, PageHead, SectionCard } from '../components/ui'
import { dashboardStats, methodBreakdown, monthlySeries, planMix } from '../lib/derive'
import { inr, monthKey, todayISO } from '../lib/format'
import { downloadCSV, todayStamp } from '../lib/csv'
import type { PayMethod } from '../lib/types'

const METHOD_LABEL: Record<PayMethod, string> = { cash: 'Cash', upi: 'UPI', card: 'Card', other: 'Other' }
const METHOD_TONE: Record<PayMethod, string> = { cash: 'bar-green', upi: 'bar-sky', card: 'bar-sun', other: 'bar-slate' }

export default function Reports() {
  const { data } = useData()
  const { t } = useLanguage()
  const { toast } = useToast()
  const today = todayISO()
  const [months, setMonths] = useState<6 | 12>(6)

  const series = useMemo(() => monthlySeries(data.payments, data.expenses, months, today), [data.payments, data.expenses, months, today])
  const keys = useMemo(() => new Set(series.map((s) => s.key)), [series])

  const totals = useMemo(() => {
    const collected = series.reduce((sum, s) => sum + s.collected, 0)
    const expenses = series.reduce((sum, s) => sum + s.expenses, 0)
    return { collected, expenses, profit: collected - expenses }
  }, [series])

  const bestMonth = useMemo(
    () => series.reduce((best, s) => (s.collected > best.collected ? s : best), series[0]),
    [series],
  )

  const periodPayments = useMemo(() => data.payments.filter((p) => keys.has(monthKey(p.paid_on))), [data.payments, keys])
  const periodExpenses = useMemo(() => data.expenses.filter((e) => keys.has(monthKey(e.spent_on))), [data.expenses, keys])

  const methods = useMemo(() => methodBreakdown(periodPayments), [periodPayments])
  const methodTotal = methods.reduce((sum, m) => sum + m.total, 0)

  const mix = useMemo(() => planMix(data.members, data.plans), [data.members, data.plans])
  const mixTotal = mix.reduce((sum, m) => sum + m.count, 0)
  const stats = useMemo(() => dashboardStats(data, today), [data, today])

  const maxBar = Math.max(1, ...series.map((s) => Math.max(s.collected, s.expenses)))
  const rangeLabel = `${series[0]?.fullLabel ?? ''} – ${series[series.length - 1]?.fullLabel ?? ''}`

  const exportMonthly = () => {
    downloadCSV(
      `kaustav-fitness-monthly-report-${todayStamp()}.csv`,
      ['Month', 'Collections (INR)', 'Expenses (INR)', 'Profit (INR)'],
      [
        ...series.map((s) => [s.fullLabel, s.collected, s.expenses, s.profit]),
        ['Total', totals.collected, totals.expenses, totals.profit],
      ],
    )
    toast('Monthly report downloaded')
  }

  const exportPayments = () => {
    const memberMap = new Map(data.members.map((m) => [m.id, m]))
    downloadCSV(
      `kaustav-fitness-payments-${todayStamp()}.csv`,
      ['Receipt No', 'Paid On', 'Member', 'Phone', 'Amount (INR)', 'Method', 'Period Start', 'Period End', 'Note'],
      periodPayments
        .slice()
        .sort((a, b) => a.paid_on.localeCompare(b.paid_on) || a.id - b.id)
        .map((p) => {
          const m = memberMap.get(p.member_id)
          return [
            p.receipt_no ?? '',
            p.paid_on,
            m?.full_name ?? 'Removed member',
            m?.phone ?? '',
            p.amount,
            METHOD_LABEL[p.method],
            p.period_start ?? '',
            p.period_end ?? '',
            p.note ?? '',
          ]
        }),
    )
    toast('Payments report downloaded')
  }

  const exportExpenses = () => {
    downloadCSV(
      `kaustav-fitness-expenses-${todayStamp()}.csv`,
      ['Date', 'Category', 'Amount (INR)', 'Note'],
      periodExpenses
        .slice()
        .sort((a, b) => a.spent_on.localeCompare(b.spent_on) || a.id - b.id)
        .map((e) => [e.spent_on, e.category, e.amount, e.note ?? '']),
    )
    toast('Expenses report downloaded')
  }

  return (
    <div className="page">
      <PageHead
        eyebrow="Insights"
        title={t('Reports')}
        subtitle="Collections, expenses, profit and member mix. Export any report as CSV for your CA."
        actions={
          <>
            <button type="button" className="btn btn-ghost" onClick={exportPayments}>
              <Icon name="download" size={16} />
              Payments CSV
            </button>
            <button type="button" className="btn btn-primary" onClick={exportMonthly}>
              <Icon name="download" size={16} />
              Monthly report
            </button>
          </>
        }
      />

      <div className="toolbar toolbar-slim">
        <div className="filter-pills" role="tablist" aria-label="Report period">
          {([6, 12] as const).map((m) => (
            <button
              key={m}
              type="button"
              role="tab"
              aria-selected={months === m}
              className={`filter-pill${months === m ? ' active' : ''}`}
              onClick={() => setMonths(m)}
            >
              Last {m} months
            </button>
          ))}
        </div>
        <div className="toolbar-note">{rangeLabel}</div>
      </div>

      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Collected · last {months} months</span>
            <span className="stat-icon">
              <Icon name="wallet" size={17} />
            </span>
          </div>
          <div className="stat-value">{inr(totals.collected)}</div>
          <div className="stat-sub">
            {periodPayments.length} {periodPayments.length === 1 ? 'receipt' : 'receipts'} · avg {inr(Math.round(totals.collected / months))}/month
          </div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Expenses · last {months} months</span>
            <span className="stat-icon">
              <Icon name="trend" size={17} />
            </span>
          </div>
          <div className="stat-value">{inr(totals.expenses)}</div>
          <div className="stat-sub">
            {periodExpenses.length} {periodExpenses.length === 1 ? 'entry' : 'entries'}
          </div>
        </div>
        <div className={`stat-card${totals.profit < 0 ? ' stat-card-danger' : ' stat-card-green'}`}>
          <div className="stat-top">
            <span className="stat-label">Net profit</span>
            <span className="stat-icon">
              <Icon name="chart" size={17} />
            </span>
          </div>
          <div className={`stat-value${totals.profit < 0 ? ' text-danger' : ''}`}>{inr(totals.profit)}</div>
          <div className="stat-sub">
            {totals.collected > 0 ? `${Math.round((totals.profit / totals.collected) * 100)}% of collections` : 'No collections yet'}
          </div>
        </div>
        <div className="stat-card stat-card-sun">
          <div className="stat-top">
            <span className="stat-label">Dues outstanding</span>
            <span className="stat-icon">
              <Icon name="alertCircle" size={17} />
            </span>
          </div>
          <div className="stat-value">{inr(stats.duesTotal)}</div>
          <div className="stat-sub">
            {stats.dues.length} {stats.dues.length === 1 ? 'member' : 'members'} · {stats.activeCount} active
          </div>
        </div>
      </div>

      <SectionCard
        icon="chart"
        title="Collections vs expenses"
        subtitle={`${rangeLabel} · highest collection: ${bestMonth ? `${bestMonth.fullLabel} (${inr(bestMonth.collected)})` : '—'}`}
        action={
          <button type="button" className="btn btn-ghost btn-sm" onClick={exportMonthly}>
            <Icon name="download" size={14} />
            CSV
          </button>
        }
      >
        <div className="chart-legend">
          <span className="legend-item">
            <span className="legend-dot legend-in" /> Collections
          </span>
          <span className="legend-item">
            <span className="legend-dot legend-out" /> Expenses
          </span>
        </div>
        <div className="chart-scroll">
          <div className="chart-bars" role="img" aria-label="Monthly collections and expenses bar chart">
            {series.map((point) => (
              <div className="chart-col" key={point.key}>
                <div className="chart-col-bars">
                  <div
                    className="chart-bar chart-bar-in"
                    style={{ height: `${point.collected === 0 ? 0 : Math.max(3, (point.collected / maxBar) * 100)}%` }}
                    title={`${point.fullLabel}: collected ${inr(point.collected)}`}
                  />
                  <div
                    className="chart-bar chart-bar-out"
                    style={{ height: `${point.expenses === 0 ? 0 : Math.max(3, (point.expenses / maxBar) * 100)}%` }}
                    title={`${point.fullLabel}: spent ${inr(point.expenses)}`}
                  />
                </div>
                <div className="chart-label">{point.label}</div>
              </div>
            ))}
          </div>
        </div>
      </SectionCard>

      <div className="two-col">
        <SectionCard
          icon="wallet"
          title="Payment methods"
          subtitle={`How members paid over the last ${months} months`}
          action={
            <button type="button" className="btn btn-ghost btn-sm" onClick={exportPayments}>
              <Icon name="download" size={14} />
              CSV
            </button>
          }
        >
          {methodTotal === 0 ? (
            <EmptyState icon="wallet" title="No payments in this period" text="Collections by cash, UPI and card will appear here." />
          ) : (
            <ul className="breakdown-list">
              {methods.map((m) => (
                <li key={m.method}>
                  <div className="breakdown-row">
                    <span className="breakdown-name">
                      <span className={`breakdown-dot ${METHOD_TONE[m.method]}`} />
                      {METHOD_LABEL[m.method]}
                      <span className="muted small">
                        {' '}
                        · {m.count} {m.count === 1 ? 'receipt' : 'receipts'}
                      </span>
                    </span>
                    <strong>
                      {inr(m.total)}{' '}
                      <span className="muted small">{methodTotal > 0 ? `${Math.round((m.total / methodTotal) * 100)}%` : '0%'}</span>
                    </strong>
                  </div>
                  <div className="progress-track">
                    <div
                      className={`progress-fill ${METHOD_TONE[m.method]}`}
                      style={{ width: `${methodTotal > 0 ? (m.total / methodTotal) * 100 : 0}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>

        <SectionCard icon="users" title="Plan mix" subtitle="Active members by current membership plan">
          {mix.length === 0 ? (
            <EmptyState icon="users" title="No active members yet" text="Add members and assign plans to see the mix." />
          ) : (
            <ul className="breakdown-list">
              {mix.map((row) => (
                <li key={row.name}>
                  <div className="breakdown-row">
                    <span className="breakdown-name">
                      {row.name} <span className="muted small">· {inr(row.revenue)} / cycle</span>
                    </span>
                    <strong>
                      {row.count} {row.count === 1 ? 'member' : 'members'}{' '}
                      <span className="muted small">{mixTotal > 0 ? `${Math.round((row.count / mixTotal) * 100)}%` : '0%'}</span>
                    </strong>
                  </div>
                  <div className="progress-track">
                    <div
                      className="progress-fill progress-fill-green"
                      style={{ width: `${mixTotal > 0 ? (row.count / mixTotal) * 100 : 0}%` }}
                    />
                  </div>
                </li>
              ))}
            </ul>
          )}
        </SectionCard>
      </div>

      <SectionCard
        icon="receipt"
        title="Month by month"
        subtitle={rangeLabel}
        action={
          <div className="row-actions">
            <button type="button" className="btn btn-ghost btn-sm" onClick={exportExpenses}>
              <Icon name="download" size={14} />
              Expenses
            </button>
            <button type="button" className="btn btn-ghost btn-sm" onClick={exportMonthly}>
              <Icon name="download" size={14} />
              Monthly
            </button>
          </div>
        }
      >
        <div className="table-wrap">
          <table className="data-table">
            <thead>
              <tr>
                <th>Month</th>
                <th className="th-right">Collections</th>
                <th className="th-right">Expenses</th>
                <th className="th-right">Profit</th>
                <th>Health</th>
              </tr>
            </thead>
            <tbody>
              {series
                .slice()
                .reverse()
                .map((s) => {
                  const margin = s.collected > 0 ? Math.round((s.profit / s.collected) * 100) : null
                  return (
                    <tr key={s.key}>
                      <td>
                        <div className="cell-title">{s.fullLabel}</div>
                        <div className="cell-sub">{s.key === monthKey(today) ? 'Current month' : s.label}</div>
                      </td>
                      <td className="th-right">
                        <span className="amount-strong">{inr(s.collected)}</span>
                      </td>
                      <td className="th-right">{inr(s.expenses)}</td>
                      <td className="th-right">
                        <span className={`amount-strong${s.profit < 0 ? ' text-danger' : s.profit > 0 ? ' text-green' : ''}`}>
                          {inr(s.profit)}
                        </span>
                      </td>
                      <td>
                        {s.collected === 0 && s.expenses === 0 ? (
                          <Badge tone="slate">No activity</Badge>
                        ) : s.profit < 0 ? (
                          <Badge tone="red">Loss{margin !== null ? ` · ${margin}%` : ''}</Badge>
                        ) : (
                          <Badge tone="green">In profit{margin !== null ? ` · ${margin}%` : ''}</Badge>
                        )}
                      </td>
                    </tr>
                  )
                })}
            </tbody>
            <tfoot>
              <tr>
                <td>Total · last {months} months</td>
                <td className="th-right">
                  <span className="amount-strong">{inr(totals.collected)}</span>
                </td>
                <td className="th-right">{inr(totals.expenses)}</td>
                <td className="th-right">
                  <span className={`amount-strong${totals.profit < 0 ? ' text-danger' : ' text-green'}`}>{inr(totals.profit)}</span>
                </td>
                <td />
              </tr>
            </tfoot>
          </table>
        </div>
      </SectionCard>
    </div>
  )
}
