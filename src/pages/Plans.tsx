import { useMemo, useState, type FormEvent } from 'react'
import { useData } from '../data/DataContext'
import { useLanguage } from '../i18n'
import { Icon } from '../components/Icon'
import { useToast } from '../components/Toast'
import { Badge, ConfirmModal, EmptyState, Modal, PageHead } from '../components/ui'
import { inr } from '../lib/format'
import { errorMessage } from '../lib/store/store'
import type { Plan } from '../lib/types'

interface PlanForm {
  name: string
  duration: string
  price: string
  description: string
  sortOrder: string
  active: boolean
}

const EMPTY_FORM: PlanForm = { name: '', duration: '30', price: '', description: '', sortOrder: '0', active: true }

export default function Plans() {
  const { data, savePlan, deletePlan } = useData()
  const { t } = useLanguage()
  const { toast } = useToast()

  const [modalOpen, setModalOpen] = useState(false)
  const [editing, setEditing] = useState<Plan | null>(null)
  const [form, setForm] = useState<PlanForm>(EMPTY_FORM)
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Plan | null>(null)
  const [deleting, setDeleting] = useState(false)

  const usage = useMemo(() => {
    const map = new Map<number, number>()
    for (const m of data.members) {
      if (m.status === 'active' && m.plan_id) map.set(m.plan_id, (map.get(m.plan_id) || 0) + 1)
    }
    return map
  }, [data.members])

  const plans = useMemo(
    () => [...data.plans].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id),
    [data.plans],
  )

  const openAdd = () => {
    setEditing(null)
    const nextOrder = plans.reduce((max, p) => Math.max(max, p.sort_order), 0) + 1
    setForm({ ...EMPTY_FORM, sortOrder: String(nextOrder) })
    setError(null)
    setModalOpen(true)
  }

  const openEdit = (plan: Plan) => {
    setEditing(plan)
    setForm({
      name: plan.name,
      duration: String(plan.duration_days),
      price: String(plan.price),
      description: plan.description || '',
      sortOrder: String(plan.sort_order),
      active: plan.active,
    })
    setError(null)
    setModalOpen(true)
  }

  const set = (patch: Partial<PlanForm>) => setForm((prev) => ({ ...prev, ...patch }))

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    const name = form.name.trim()
    const duration = Math.round(Number(form.duration))
    const price = Math.round(Number(form.price) * 100) / 100
    if (name.length < 1) {
      setError('Enter a plan name.')
      return
    }
    if (!Number.isFinite(duration) || duration < 1 || duration > 3650) {
      setError('Duration must be between 1 and 3650 days.')
      return
    }
    if (!Number.isFinite(price) || price < 0) {
      setError('Enter a valid price (0 or more).')
      return
    }
    setSaving(true)
    try {
      await savePlan(
        {
          name: name.slice(0, 60),
          duration_days: duration,
          price,
          description: form.description.trim() || null,
          active: form.active,
          sort_order: Math.round(Number(form.sortOrder) || 0),
        },
        editing?.id,
      )
      toast(editing ? `${name} updated` : `${name} plan added`)
      setModalOpen(false)
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deletePlan(deleteTarget.id)
      toast(`${deleteTarget.name} plan removed`)
      setDeleteTarget(null)
    } catch (e) {
      toast(errorMessage(e), 'error')
    } finally {
      setDeleting(false)
    }
  }

  const previewDuration = Math.round(Number(form.duration) || 0)
  const previewPrice = Number(form.price) || 0

  return (
    <div className="page">
      <PageHead
        eyebrow="Membership"
        title={t('Plans')}
        subtitle="Your membership packages. Prices here prefill the fee collection form."
        actions={
          <button type="button" className="btn btn-primary" onClick={openAdd}>
            <Icon name="plus" size={16} />
            Add plan
          </button>
        }
      />

      {plans.length === 0 ? (
        <div className="card">
          <EmptyState
            icon="receipt"
            title="No plans yet"
            text="Create membership plans like Monthly, Quarterly or Annual so fees are quick to collect."
            action={
              <button type="button" className="btn btn-primary" onClick={openAdd}>
                <Icon name="plus" size={16} />
                Add plan
              </button>
            }
          />
        </div>
      ) : (
        <div className="plan-grid">
          {plans.map((plan) => {
            const count = usage.get(plan.id) || 0
            const perMonth = plan.duration_days > 0 ? Math.round((plan.price / plan.duration_days) * 30) : 0
            return (
              <article key={plan.id} className={`card card-pad plan-tile${plan.active ? '' : ' plan-tile-inactive'}`}>
                <div className="plan-tile-head">
                  <div>
                    <h2 className="plan-tile-name">{plan.name}</h2>
                    <div className="plan-tile-duration">
                      {plan.duration_days} days{plan.duration_days === 365 ? ' · 1 year' : plan.duration_days === 180 ? ' · 6 months' : plan.duration_days === 90 ? ' · 3 months' : plan.duration_days === 30 ? ' · 1 month' : ''}
                    </div>
                  </div>
                  <Badge tone={plan.active ? 'green' : 'slate'}>{plan.active ? 'Active' : 'Inactive'}</Badge>
                </div>
                <div className="plan-tile-price">{inr(plan.price)}</div>
                <div className="plan-tile-monthly">
                  {plan.duration_days > 30 ? `≈ ${inr(perMonth)} per month` : 'Billed every month'}
                </div>
                {plan.description ? <p className="plan-tile-desc">{plan.description}</p> : <p className="plan-tile-desc muted">No description</p>}
                <div className="plan-tile-foot">
                  <span className="plan-tile-usage">
                    <Icon name="users" size={15} />
                    {count} active {count === 1 ? 'member' : 'members'}
                  </span>
                  <span className="row-actions">
                    <button type="button" className="icon-btn" onClick={() => openEdit(plan)} title="Edit plan" aria-label={`Edit ${plan.name}`}>
                      <Icon name="edit" size={16} />
                    </button>
                    <button
                      type="button"
                      className="icon-btn icon-btn-danger"
                      onClick={() => setDeleteTarget(plan)}
                      title="Delete plan"
                      aria-label={`Delete ${plan.name}`}
                    >
                      <Icon name="trash" size={16} />
                    </button>
                  </span>
                </div>
              </article>
            )
          })}
        </div>
      )}

      <div className="note-card">
        <Icon name="info" size={17} />
        <div>
          <strong>How plans work</strong>
          <p>
            Plans are templates. When you collect a fee, the chosen plan fills the amount and duration, and the member&apos;s
            plan dates move forward from their renewal date. Changing a plan&apos;s price later does not change existing members
            until their next renewal.
          </p>
        </div>
      </div>

      <Modal
        open={modalOpen}
        onClose={() => setModalOpen(false)}
        title={editing ? 'Edit plan' : 'Add plan'}
        subtitle={editing ? `Update ${editing.name}.` : 'Create a membership package for your gym.'}
        size="md"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setModalOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="plan-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : editing ? 'Save changes' : 'Add plan'}
            </button>
          </>
        }
      >
        <form id="plan-form" className="form" onSubmit={submit} noValidate>
          {error ? (
            <div className="alert alert-error" role="alert">
              <Icon name="alertCircle" size={17} />
              <div className="alert-body">{error}</div>
            </div>
          ) : null}
          <div className="field">
            <label className="label" htmlFor="plan-name">
              Plan name
            </label>
            <input
              id="plan-name"
              className="input"
              value={form.name}
              onChange={(e) => set({ name: e.target.value })}
              placeholder="Monthly"
              maxLength={60}
            />
          </div>
          <div className="field-row">
            <div className="field">
              <label className="label" htmlFor="plan-duration">
                Duration (days)
              </label>
              <input
                id="plan-duration"
                className="input"
                inputMode="numeric"
                value={form.duration}
                onChange={(e) => set({ duration: e.target.value.replace(/\D/g, '') })}
                placeholder="30"
              />
            </div>
            <div className="field">
              <label className="label" htmlFor="plan-price">
                Price (₹)
              </label>
              <input
                id="plan-price"
                className="input"
                inputMode="decimal"
                value={form.price}
                onChange={(e) => set({ price: e.target.value.replace(/[^\d.]/g, '') })}
                placeholder="1200"
              />
            </div>
          </div>
          {previewDuration > 0 && previewPrice >= 0 && form.price !== '' ? (
            <div className="plan-preview">
              <Icon name="receipt" size={16} />
              <span>
                <strong>{form.name.trim() || 'Plan'}</strong> · {inr(previewPrice)} for {previewDuration} days
                {previewDuration !== 30 ? ` · ≈ ${inr(Math.round((previewPrice / previewDuration) * 30))} per 30 days` : ''}
              </span>
            </div>
          ) : null}
          <div className="field">
            <label className="label" htmlFor="plan-description">
              Description (optional)
            </label>
            <textarea
              id="plan-description"
              className="input"
              rows={2}
              value={form.description}
              onChange={(e) => set({ description: e.target.value })}
              placeholder="What's included in this plan?"
              maxLength={200}
            />
          </div>
          <div className="field-row">
            <div className="field">
              <label className="label" htmlFor="plan-order">
                Sort order
              </label>
              <input
                id="plan-order"
                className="input"
                inputMode="numeric"
                value={form.sortOrder}
                onChange={(e) => set({ sortOrder: e.target.value.replace(/[^\d-]/g, '') })}
                placeholder="1"
              />
            </div>
            <div className="field">
              <span className="label">Availability</span>
              <label className="field-check field-check-inline">
                <input type="checkbox" checked={form.active} onChange={(e) => set({ active: e.target.checked })} />
                <span>
                  Active — show this plan when collecting fees
                  <span className="field-hint block">Inactive plans stay on record but are hidden from new collections.</span>
                </span>
              </label>
            </div>
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={deleteTarget !== null}
        title="Delete this plan?"
        message={
          <>
            <strong>{deleteTarget?.name}</strong> will be removed. Members currently on it keep their plan name, price and end
            date, but won&apos;t be linked to the plan template any more.
          </>
        }
        confirmLabel="Delete plan"
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  )
}
