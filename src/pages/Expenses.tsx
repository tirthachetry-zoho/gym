import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useData } from '../data/DataContext'
import { useLanguage } from '../i18n'
import { Icon } from '../components/Icon'
import { useToast } from '../components/Toast'
import { Badge, ConfirmModal, EmptyState, Modal, PageHead } from '../components/ui'
import { addMonthsToKey, fmtDate, inr, monthKey, monthLabelFromKey, parseISODate, todayISO } from '../lib/format'
import { errorMessage } from '../lib/store/store'
import { EXPENSE_CATEGORIES, type Expense } from '../lib/types'

export default function Expenses() {
  const { data, addExpense, deleteExpense } = useData()
  const { t } = useLanguage()
  const { toast } = useToast()
  const today = todayISO()
  const thisMonth = monthKey(today)
  const lastMonth = addMonthsToKey(thisMonth, -1)
  const [searchParams, setSearchParams] = useSearchParams()

  const [month, setMonth] = useState<string>(thisMonth)
  const [addOpen, setAddOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Expense | null>(null)
  const [deleting, setDeleting] = useState(false)

  const [category, setCategory] = useState(EXPENSE_CATEGORIES[0])
  const [customCategory, setCustomCategory] = useState('')
  const [amount, setAmount] = useState('')
  const [spentOn, setSpentOn] = useState(today)
  const [note, setNote] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  const openAdd = () => {
    setCategory(EXPENSE_CATEGORIES[0])
    setCustomCategory('')
    setAmount('')
    setSpentOn(today)
    setNote('')
    setFormError(null)
    setAddOpen(true)
  }

  useEffect(() => {
    if (searchParams.get('add') === '1') {
      openAdd()
      const next = new URLSearchParams(searchParams)
      next.delete('add')
      setSearchParams(next, { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  const monthOptions = useMemo(() => {
    const keys = new Set<string>([thisMonth, lastMonth])
    for (const e of data.expenses) keys.add(monthKey(e.spent_on))
    return Array.from(keys).sort((a, b) => b.localeCompare(a))
  }, [data.expenses, thisMonth, lastMonth])

  const totals = useMemo(() => {
    let current = 0
    let previous = 0
    let currentCount = 0
    const byCategory = new Map<string, number>()
    for (const e of data.expenses) {
      const key = monthKey(e.spent_on)
      if (key === thisMonth) {
        current += e.amount
        currentCount += 1
        byCategory.set(e.category, (byCategory.get(e.category) || 0) + e.amount)
      } else if (key === lastMonth) {
        previous += e.amount
      }
    }
    const top = Array.from(byCategory.entries()).sort((a, b) => b[1] - a[1])[0] ?? null
    return { current, previous, currentCount, top, byCategory }
  }, [data.expenses, thisMonth, lastMonth])

  const rows = useMemo(
    () =>
      data.expenses
        .filter((e) => month === 'all' || monthKey(e.spent_on) === month)
        .sort((a, b) => b.spent_on.localeCompare(a.spent_on) || b.id - a.id),
    [data.expenses, month],
  )
  const rowsTotal = rows.reduce((sum, e) => sum + e.amount, 0)
  const changePct = totals.previous > 0 ? Math.round(((totals.current - totals.previous) / totals.previous) * 100) : null
  const monthName = monthLabelFromKey(thisMonth)

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError(null)
    const cleanCategory = category === '__custom' ? customCategory.trim() : category
    const numeric = Math.round(Number(amount) * 100) / 100
    if (!cleanCategory) {
      setFormError('Enter a category for this expense.')
      return
    }
    if (!(numeric > 0)) {
      setFormError('Enter an amount greater than zero.')
      return
    }
    if (!spentOn) {
      setFormError('Choose the date you paid.')
      return
    }
    setSaving(true)
    try {
      await addExpense({ category: cleanCategory.slice(0, 60), amount: numeric, spent_on: spentOn, note: note.trim() || null })
      toast(`${cleanCategory} expense of ${inr(numeric)} saved`)
      setAddOpen(false)
      setMonth(monthKey(spentOn))
    } catch (e) {
      setFormError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteExpense(deleteTarget.id)
      toast('Expense removed')
      setDeleteTarget(null)
    } catch (e) {
      toast(errorMessage(e), 'error')
    } finally {
      setDeleting(false)
    }
  }

  const topCategories = useMemo(() => Array.from(totals.byCategory.entries()).sort((a, b) => b[1] - a[1]), [totals.byCategory])

  return (
    <div className="page">
      <PageHead
        eyebrow="Khata"
        title={t('Expenses')}
        subtitle="Rent, salaries, electricity and everything else the gym spends."
        actions={
          <button type="button" className="btn btn-primary" onClick={openAdd}>
            <Icon name="plus" size={16} />
            {t('Add expense')}
          </button>
        }
      />

      <div className="stat-grid">
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Spent in {monthName}</span>
            <span className="stat-icon">
              <Icon name="trend" size={17} />
            </span>
          </div>
          <div className="stat-value">{inr(totals.current)}</div>
          <div className="stat-sub">{totals.currentCount} entries</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Last month</span>
            <span className="stat-icon">
              <Icon name="calendar" size={17} />
            </span>
          </div>
          <div className="stat-value">{inr(totals.previous)}</div>
          <div className="stat-sub">{monthLabelFromKey(lastMonth)}</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Month-on-month</span>
            <span className="stat-icon">
              <Icon name="activity" size={17} />
            </span>
          </div>
          <div className="stat-value">
            {changePct === null ? '—' : `${changePct > 0 ? '+' : ''}${changePct}%`}
          </div>
          <div className="stat-sub">{changePct === null ? 'No spend last month' : changePct > 0 ? 'Spending is up' : changePct < 0 ? 'Spending is down' : 'Same as last month'}</div>
        </div>
        <div className="stat-card stat-card-sun">
          <div className="stat-top">
            <span className="stat-label">Top category</span>
            <span className="stat-icon">
              <Icon name="receipt" size={17} />
            </span>
          </div>
          <div className="stat-value stat-value-sm">{totals.top ? totals.top[0] : '—'}</div>
          <div className="stat-sub">{totals.top ? `${inr(totals.top[1])} this month` : 'Nothing recorded yet'}</div>
        </div>
      </div>

      <div className="toolbar">
        <div className="toolbar-selects">
          <select className="input input-compact" value={month} onChange={(e) => setMonth(e.target.value)} aria-label="Filter by month">
            <option value="all">All months</option>
            {monthOptions.map((key) => (
              <option key={key} value={key}>
                {monthLabelFromKey(key)}
              </option>
            ))}
          </select>
        </div>
        <div className="toolbar-note">
          Showing <strong>{rows.length}</strong> {rows.length === 1 ? 'entry' : 'entries'} · <strong>{inr(rowsTotal)}</strong>
        </div>
      </div>

      <div className="expense-layout">
        <div className="card table-card">
          {rows.length === 0 ? (
            <EmptyState
              icon="trend"
              title={data.expenses.length === 0 ? 'No expenses recorded' : 'No expenses in this month'}
              text={data.expenses.length === 0 ? 'Record rent, salaries and other costs to see your true monthly profit on the dashboard.' : 'Pick another month or add an expense.'}
              action={
                <button type="button" className="btn btn-primary" onClick={openAdd}>
                  <Icon name="plus" size={16} />
                  Add expense
                </button>
              }
            />
          ) : (
            <div className="table-wrap">
              <table className="data-table">
                <thead>
                  <tr>
                    <th>Date</th>
                    <th>Category</th>
                    <th>Note</th>
                    <th className="th-right">Amount</th>
                    <th className="th-right">Actions</th>
                  </tr>
                </thead>
                <tbody>
                  {rows.map((expense) => (
                    <tr key={expense.id}>
                      <td>{fmtDate(expense.spent_on)}</td>
                      <td>
                        <Badge tone="slate">{expense.category}</Badge>
                      </td>
                      <td className="cell-note">{expense.note || '—'}</td>
                      <td className="th-right">
                        <span className="amount-strong">{inr(expense.amount)}</span>
                      </td>
                      <td>
                        <div className="row-actions">
                          <button
                            type="button"
                            className="icon-btn icon-btn-danger"
                            onClick={() => setDeleteTarget(expense)}
                            title="Delete expense"
                            aria-label="Delete expense"
                          >
                            <Icon name="trash" size={16} />
                          </button>
                        </div>
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>

        <aside className="card card-pad">
          <div className="section-head">
            <h2 className="section-title">By category</h2>
            <span className="muted small">{month === 'all' ? 'All months' : monthLabelFromKey(month)}</span>
          </div>
          {month === thisMonth && topCategories.length > 0 ? (
            <ul className="breakdown-list">
              {topCategories.map(([name, total]) => (
                <li key={name}>
                  <div className="breakdown-row">
                    <span>{name}</span>
                    <strong>{inr(total)}</strong>
                  </div>
                  <div className="progress-track">
                    <div className="progress-fill" style={{ width: `${totals.current > 0 ? Math.max(4, (total / totals.current) * 100) : 0}%` }} />
                  </div>
                </li>
              ))}
            </ul>
          ) : (
            <p className="muted small">
              {month === thisMonth
                ? 'No expenses this month yet.'
                : 'Category split is shown for the current month on the dashboard. Select this month to see the split here.'}
            </p>
          )}
          <div className="side-note">
            <Icon name="info" size={15} />
            <span>Expenses reduce your monthly profit. They are only visible to the gym owner.</span>
          </div>
        </aside>
      </div>

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="Add expense"
        subtitle="Record money spent by the gym."
        size="md"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setAddOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="expense-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : 'Save expense'}
            </button>
          </>
        }
      >
        <form id="expense-form" className="form" onSubmit={submit} noValidate>
          {formError ? (
            <div className="alert alert-error" role="alert">
              <Icon name="alertCircle" size={17} />
              <div className="alert-body">{formError}</div>
            </div>
          ) : null}
          <div className="field-row">
            <div className="field">
              <label className="label" htmlFor="expense-category">
                Category
              </label>
              <select id="expense-category" className="input" value={category} onChange={(e) => setCategory(e.target.value)}>
                {EXPENSE_CATEGORIES.map((c) => (
                  <option key={c} value={c}>
                    {c}
                  </option>
                ))}
                <option value="__custom">Other (type below)…</option>
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="expense-amount">
                Amount (₹)
              </label>
              <input
                id="expense-amount"
                className="input"
                inputMode="decimal"
                value={amount}
                onChange={(e) => setAmount(e.target.value.replace(/[^\d.]/g, ''))}
                placeholder="8000"
              />
            </div>
          </div>
          {category === '__custom' ? (
            <div className="field">
              <label className="label" htmlFor="expense-custom-category">
                Custom category
              </label>
              <input
                id="expense-custom-category"
                className="input"
                maxLength={60}
                value={customCategory}
                onChange={(e) => setCustomCategory(e.target.value)}
                placeholder="Repairs, insurance, music licence…"
              />
            </div>
          ) : null}
          <div className="field-row">
            <div className="field">
              <label className="label" htmlFor="expense-date">
                Spent on
              </label>
              <input id="expense-date" type="date" className="input" value={spentOn} onChange={(e) => setSpentOn(e.target.value || today)} />
            </div>
            <div className="field">
              <label className="label" htmlFor="expense-note">
                Note (optional)
              </label>
              <input
                id="expense-note"
                className="input"
                value={note}
                onChange={(e) => setNote(e.target.value)}
                placeholder="Paid by UPI to landlord"
                maxLength={160}
              />
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={deleteTarget !== null}
        title="Delete this expense?"
        message={
          <>
            <strong>{deleteTarget?.category}</strong> · {deleteTarget ? inr(deleteTarget.amount) : ''} ·{' '}
            {deleteTarget ? fmtDate(deleteTarget.spent_on) : ''} will be removed from your khata.
          </>
        }
        confirmLabel="Delete expense"
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />
      <p className="sr-only">{parseISODate(today).getFullYear()} {t('Expenses')}</p>
    </div>
  )
}
