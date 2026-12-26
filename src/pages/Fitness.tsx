import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthContext'
import { useData } from '../data/DataContext'
import { useLanguage } from '../i18n'
import { Icon } from '../components/Icon'
import { useToast } from '../components/Toast'
import { Avatar, Badge, ConfirmModal, EmptyState, Modal, PageHead, SectionCard } from '../components/ui'
import { GYM_TEMPLATES, type GymTemplate } from '../lib/templates'
import { fmtDate, inr, nullableNumber, todayISO } from '../lib/format'
import { errorMessage } from '../lib/store/store'
import type { Assignment, AssignmentKind, Member, ProgressLog } from '../lib/types'

export default function Fitness() {
  const { user } = useAuth()
  if (user?.role === 'member') return <MemberFitness />
  return <TrainerFitness />
}

// ---------------------------------------------------------------------------
// Shared bits
// ---------------------------------------------------------------------------

function ProgressChart({ logs }: { logs: ProgressLog[] }) {
  const points = logs
    .filter((l) => typeof l.weight_kg === 'number')
    .slice()
    .sort((a, b) => a.logged_on.localeCompare(b.logged_on))
  if (points.length === 0) return null
  const weights = points.map((p) => p.weight_kg as number)
  const min = Math.min(...weights)
  const max = Math.max(...weights)
  const span = max - min || 1
  const W = 320
  const H = 96
  const padX = 12
  const padY = 12
  const coords = points.map((p, i) => {
    const x = points.length === 1 ? W / 2 : padX + (i / (points.length - 1)) * (W - padX * 2)
    const y = H - padY - (((p.weight_kg as number) - min) / span) * (H - padY * 2)
    return { x, y, log: p }
  })
  const path = coords.map((c, i) => `${i === 0 ? 'M' : 'L'}${c.x.toFixed(1)},${c.y.toFixed(1)}`).join(' ')
  const first = points[0]
  const last = points[points.length - 1]
  const delta = Math.round(((last.weight_kg as number) - (first.weight_kg as number)) * 10) / 10
  return (
    <div className="progress-chart">
      <div className="progress-chart-head">
        <div>
          <div className="eyebrow">Weight trend</div>
          <div className="progress-chart-value">
            {(last.weight_kg as number).toFixed(1)} kg{' '}
            {points.length > 1 ? (
              <span className={`delta ${delta <= 0 ? 'delta-good' : 'delta-up'}`}>
                {delta > 0 ? '+' : ''}
                {delta.toFixed(1)} kg
              </span>
            ) : null}
          </div>
        </div>
        <div className="progress-chart-range">
          <span>{first.logged_on.slice(0, 7)} → {last.logged_on.slice(0, 7)}</span>
          <span>
            {min.toFixed(1)}–{max.toFixed(1)} kg
          </span>
        </div>
      </div>
      <svg viewBox={`0 0 ${W} ${H}`} className="chart-svg" role="img" aria-label="Weight trend chart">
        <line x1={padX} y1={H - padY} x2={W - padX} y2={H - padY} stroke="#ded5c4" strokeWidth="1" strokeDasharray="3 4" />
        {coords.length > 1 ? <path d={path} fill="none" stroke="#14432f" strokeWidth="2.5" strokeLinecap="round" strokeLinejoin="round" /> : null}
        {coords.map((c) => (
          <circle key={c.log.id} cx={c.x} cy={c.y} r="4" fill="#f2b33d" stroke="#14432f" strokeWidth="2">
            <title>
              {fmtDate(c.log.logged_on)} · {(c.log.weight_kg as number).toFixed(1)} kg
            </title>
          </circle>
        ))}
      </svg>
    </div>
  )
}

function AssignmentCard({
  assignment,
  editable,
  onEdit,
  onDelete,
}: {
  assignment: Assignment
  editable: boolean
  onEdit?: () => void
  onDelete?: () => void
}) {
  return (
    <article className={`assignment-card assignment-${assignment.kind}`}>
      <div className="assignment-head">
        <span className="assignment-icon">
          <Icon name={assignment.kind === 'workout' ? 'dumbbell' : 'activity'} size={16} />
        </span>
        <div className="assignment-title-wrap">
          <div className="assignment-title">{assignment.title}</div>
          <div className="assignment-date">
            {assignment.kind === 'workout' ? 'Workout' : 'Diet chart'}
            {assignment.created_at ? ` · added ${fmtDate(assignment.created_at.slice(0, 10))}` : ''}
          </div>
        </div>
        {editable ? (
          <div className="row-actions">
            <button type="button" className="icon-btn" onClick={onEdit} title="Edit" aria-label="Edit plan">
              <Icon name="edit" size={15} />
            </button>
            <button type="button" className="icon-btn icon-btn-danger" onClick={onDelete} title="Delete" aria-label="Delete plan">
              <Icon name="trash" size={15} />
            </button>
          </div>
        ) : null}
      </div>
      <div className="assignment-content">{assignment.content}</div>
    </article>
  )
}

interface AssignmentModalProps {
  open: boolean
  onClose: () => void
  memberId: number
  kind: AssignmentKind
  editing: Assignment | null
}

function AssignmentModal({ open, onClose, memberId, kind, editing }: AssignmentModalProps) {
  const { saveAssignment } = useData()
  const { toast } = useToast()
  const templates = useMemo(() => GYM_TEMPLATES.filter((t) => t.kind === kind), [kind])
  const [title, setTitle] = useState('')
  const [content, setContent] = useState('')
  const [templateId, setTemplateId] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setError(null)
    if (editing) {
      setTitle(editing.title)
      setContent(editing.content)
      setTemplateId('')
      return
    }
    setTitle('')
    setContent('')
    const first = templates[0]
    setTemplateId(first?.id ?? '')
    if (first) {
      setTitle(first.title)
      setContent(first.content)
    }
  }, [open, editing, templates])

  const applyTemplate = (tpl: GymTemplate | undefined) => {
    setTemplateId(tpl?.id ?? '')
    if (tpl) {
      setTitle(tpl.title)
      setContent(tpl.content)
    }
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    if (title.trim().length < 2) {
      setError('Give this plan a title.')
      return
    }
    if (content.trim().length < 5) {
      setError('Write the exercises or meals for the member.')
      return
    }
    setSaving(true)
    try {
      await saveAssignment(
        { member_id: memberId, kind, title: title.trim().slice(0, 120), content: content.trim() },
        editing?.id,
      )
      toast(editing ? 'Plan updated' : kind === 'workout' ? 'Workout assigned' : 'Diet chart assigned')
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? `Edit ${kind === 'workout' ? 'workout' : 'diet chart'}` : kind === 'workout' ? 'Assign a workout' : 'Assign a diet chart'}
      subtitle={editing ? 'Update the plan for this member.' : 'Start from a ready-made chart or write your own.'}
      size="lg"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="assignment-form" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : editing ? 'Save changes' : kind === 'workout' ? 'Assign workout' : 'Assign diet chart'}
          </button>
        </>
      }
    >
      <form id="assignment-form" className="form" onSubmit={submit} noValidate>
        {error ? (
          <div className="alert alert-error" role="alert">
            <Icon name="alertCircle" size={17} />
            <div className="alert-body">{error}</div>
          </div>
        ) : null}

        <div className="field">
          <label className="label" htmlFor="assignment-template">
            Start from a template
          </label>
          <select id="assignment-template" className="input" value={templateId} onChange={(e) => applyTemplate(templates.find((t) => t.id === e.target.value))}>
            <option value="">Write from scratch</option>
            {templates.map((tpl) => (
              <option key={tpl.id} value={tpl.id}>
                {tpl.title} — {tpl.subtitle}
              </option>
            ))}
          </select>
        </div>

        <div className="field">
          <label className="label" htmlFor="assignment-title">
            Title
          </label>
          <input
            id="assignment-title"
            className="input"
            value={title}
            onChange={(e) => setTitle(e.target.value)}
            placeholder={kind === 'workout' ? 'Fat-loss starter (4 days)' : 'High-protein veg chart'}
            maxLength={120}
          />
        </div>

        <div className="field">
          <label className="label" htmlFor="assignment-content">
            {kind === 'workout' ? 'Workout details — one day per line' : 'Meals — one meal per line'}
          </label>
          <textarea
            id="assignment-content"
            className="input"
            rows={9}
            value={content}
            onChange={(e) => setContent(e.target.value)}
            placeholder={
              kind === 'workout'
                ? 'Day 1 — Push: bench press 4×8…\nDay 2 — Legs: squats 4×8…'
                : 'Breakfast: 2 eggs + toast…\nLunch: dal, roti, salad…'
            }
          />
        </div>
      </form>
    </Modal>
  )
}

interface ProgressModalProps {
  open: boolean
  onClose: () => void
  memberId: number
  editing: ProgressLog | null
}

function ProgressModal({ open, onClose, memberId, editing }: ProgressModalProps) {
  const { saveProgress } = useData()
  const { toast } = useToast()
  const [loggedOn, setLoggedOn] = useState(todayISO())
  const [weight, setWeight] = useState('')
  const [waist, setWaist] = useState('')
  const [bodyFat, setBodyFat] = useState('')
  const [chest, setChest] = useState('')
  const [height, setHeight] = useState('')
  const [notes, setNotes] = useState('')
  const [error, setError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (!open) return
    setError(null)
    if (editing) {
      setLoggedOn(editing.logged_on)
      setWeight(editing.weight_kg != null ? String(editing.weight_kg) : '')
      setWaist(editing.waist_cm != null ? String(editing.waist_cm) : '')
      setBodyFat(editing.body_fat_pct != null ? String(editing.body_fat_pct) : '')
      setChest(editing.chest_cm != null ? String(editing.chest_cm) : '')
      setHeight(editing.height_cm != null ? String(editing.height_cm) : '')
      setNotes(editing.notes || '')
    } else {
      setLoggedOn(todayISO())
      setWeight('')
      setWaist('')
      setBodyFat('')
      setChest('')
      setHeight('')
      setNotes('')
    }
  }, [open, editing])

  const clean = (value: string) => value.replace(/[^\d.]/g, '')

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    const w = nullableNumber(weight)
    const wa = nullableNumber(waist)
    const bf = nullableNumber(bodyFat)
    const ch = nullableNumber(chest)
    const ht = nullableNumber(height)
    if (w != null && (w < 20 || w > 400)) return setError('Weight should be between 20 and 400 kg.')
    if (wa != null && (wa < 30 || wa > 250)) return setError('Waist should be between 30 and 250 cm.')
    if (bf != null && (bf < 2 || bf > 70)) return setError('Body fat should be between 2 and 70%.')
    if (ch != null && (ch < 40 || ch > 250)) return setError('Chest should be between 40 and 250 cm.')
    if (ht != null && (ht < 80 || ht > 250)) return setError('Height should be between 80 and 250 cm.')
    if (w == null && wa == null && bf == null && ch == null && ht == null && !notes.trim()) {
      return setError('Enter at least one measurement or a note.')
    }
    setSaving(true)
    try {
      await saveProgress(
        {
          member_id: memberId,
          logged_on: loggedOn || todayISO(),
          weight_kg: w,
          waist_cm: wa,
          body_fat_pct: bf,
          chest_cm: ch,
          height_cm: ht,
          notes: notes.trim() || null,
        },
        editing?.id,
      )
      toast(editing ? 'Measurement updated' : 'Measurement logged')
      onClose()
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  return (
    <Modal
      open={open}
      onClose={onClose}
      title={editing ? 'Edit measurement' : 'Log measurement'}
      subtitle="Track weight, waist, body fat and more over time."
      size="md"
      footer={
        <>
          <button type="button" className="btn btn-ghost" onClick={onClose} disabled={saving}>
            Cancel
          </button>
          <button type="submit" form="progress-form" className="btn btn-primary" disabled={saving}>
            {saving ? 'Saving…' : editing ? 'Save changes' : 'Save measurement'}
          </button>
        </>
      }
    >
      <form id="progress-form" className="form" onSubmit={submit} noValidate>
        {error ? (
          <div className="alert alert-error" role="alert">
            <Icon name="alertCircle" size={17} />
            <div className="alert-body">{error}</div>
          </div>
        ) : null}
        <div className="field">
          <label className="label" htmlFor="progress-date">
            Date
          </label>
          <input id="progress-date" type="date" className="input" value={loggedOn} onChange={(e) => setLoggedOn(e.target.value || todayISO())} />
        </div>
        <div className="field-row field-row-3">
          <div className="field">
            <label className="label" htmlFor="progress-weight">
              Weight (kg)
            </label>
            <input id="progress-weight" className="input" inputMode="decimal" value={weight} onChange={(e) => setWeight(clean(e.target.value))} placeholder="72.5" />
          </div>
          <div className="field">
            <label className="label" htmlFor="progress-waist">
              Waist (inch/cm)
            </label>
            <input id="progress-waist" className="input" inputMode="decimal" value={waist} onChange={(e) => setWaist(clean(e.target.value))} placeholder="34" />
          </div>
          <div className="field">
            <label className="label" htmlFor="progress-fat">
              Body fat (%)
            </label>
            <input id="progress-fat" className="input" inputMode="decimal" value={bodyFat} onChange={(e) => setBodyFat(clean(e.target.value))} placeholder="24" />
          </div>
        </div>
        <div className="field-row">
          <div className="field">
            <label className="label" htmlFor="progress-chest">
              Chest (cm)
            </label>
            <input id="progress-chest" className="input" inputMode="decimal" value={chest} onChange={(e) => setChest(clean(e.target.value))} placeholder="96" />
          </div>
          <div className="field">
            <label className="label" htmlFor="progress-height">
              Height (cm)
            </label>
            <input id="progress-height" className="input" inputMode="decimal" value={height} onChange={(e) => setHeight(clean(e.target.value))} placeholder="170" />
          </div>
        </div>
        <div className="field">
          <label className="label" htmlFor="progress-notes">
            Notes (optional)
          </label>
          <textarea
            id="progress-notes"
            className="input"
            rows={2}
            value={notes}
            onChange={(e) => setNotes(e.target.value)}
            placeholder="Energy levels, diet adherence, how clothes fit…"
            maxLength={500}
          />
        </div>
        <p className="hint">Fill only what you measured. Compare logs over time to see progress.</p>
      </form>
    </Modal>
  )
}

// ---------------------------------------------------------------------------
// Trainer / owner view
// ---------------------------------------------------------------------------

function TrainerFitness() {
  const { data, deleteAssignment, deleteProgress } = useData()
  const { t } = useLanguage()
  const { toast } = useToast()
  const [query, setQuery] = useState('')
  const [selectedId, setSelectedId] = useState<number | null>(null)
  const [assignmentModal, setAssignmentModal] = useState<{ kind: AssignmentKind; editing: Assignment | null } | null>(null)
  const [progressModal, setProgressModal] = useState<{ editing: ProgressLog | null } | null>(null)
  const [deleteAssignmentTarget, setDeleteAssignmentTarget] = useState<Assignment | null>(null)
  const [deleteProgressTarget, setDeleteProgressTarget] = useState<ProgressLog | null>(null)
  const [deleting, setDeleting] = useState(false)

  const members = useMemo(() => data.members.filter((m) => m.status === 'active'), [data.members])
  const countsByMember = useMemo(() => {
    const map = new Map<number, { workouts: number; diets: number; progress: number }>()
    for (const m of data.members) map.set(m.id, { workouts: 0, diets: 0, progress: 0 })
    for (const a of data.assignments) {
      const c = map.get(a.member_id)
      if (c) {
        if (a.kind === 'workout') c.workouts += 1
        else c.diets += 1
      }
    }
    for (const p of data.progress) {
      const c = map.get(p.member_id)
      if (c) c.progress += 1
    }
    return map
  }, [data.members, data.assignments, data.progress])

  const filteredMembers = useMemo(() => {
    const q = query.trim().toLowerCase()
    const digits = q.replace(/\D/g, '')
    return members
      .filter((m) => !q || m.full_name.toLowerCase().includes(q) || (digits && m.phone.includes(digits)))
      .sort((a, b) => a.full_name.localeCompare(b.full_name))
  }, [members, query])

  const selected = useMemo<Member | null>(() => {
    if (filteredMembers.length === 0) return null
    return filteredMembers.find((m) => m.id === selectedId) ?? filteredMembers[0]
  }, [filteredMembers, selectedId])

  const workouts = useMemo(
    () => (selected ? data.assignments.filter((a) => a.member_id === selected.id && a.kind === 'workout') : []),
    [data.assignments, selected],
  )
  const diets = useMemo(
    () => (selected ? data.assignments.filter((a) => a.member_id === selected.id && a.kind === 'diet') : []),
    [data.assignments, selected],
  )
  const progress = useMemo(
    () =>
      selected
        ? data.progress
            .filter((p) => p.member_id === selected.id)
            .sort((a, b) => b.logged_on.localeCompare(a.logged_on) || b.id - a.id)
        : [],
    [data.progress, selected],
  )

  const confirmDeleteAssignment = async () => {
    if (!deleteAssignmentTarget) return
    setDeleting(true)
    try {
      await deleteAssignment(deleteAssignmentTarget.id)
      toast('Plan removed')
      setDeleteAssignmentTarget(null)
    } catch (e) {
      toast(errorMessage(e), 'error')
    } finally {
      setDeleting(false)
    }
  }

  const confirmDeleteProgress = async () => {
    if (!deleteProgressTarget) return
    setDeleting(true)
    try {
      await deleteProgress(deleteProgressTarget.id)
      toast('Measurement removed')
      setDeleteProgressTarget(null)
    } catch (e) {
      toast(errorMessage(e), 'error')
    } finally {
      setDeleting(false)
    }
  }

  return (
    <div className="page">
      <PageHead
        eyebrow="Training"
        title={t('Fitness')}
        subtitle="Assign workouts and diet charts, and keep progress measurements for every member."
      />

      <div className="fitness-layout">
        <aside className="card card-pad fitness-picker">
          <div className="section-head">
            <h2 className="section-title">Members</h2>
            <Badge tone="slate">{members.length}</Badge>
          </div>
          <div className="search-box search-box-inline">
            <Icon name="search" size={16} />
            <input
              className="input input-search"
              placeholder="Search members…"
              value={query}
              onChange={(e) => setQuery(e.target.value)}
              aria-label="Search members for fitness plans"
            />
          </div>
          {filteredMembers.length === 0 ? (
            <p className="muted small">No active members found.</p>
          ) : (
            <ul className="pick-list">
              {filteredMembers.map((m) => {
                const c = countsByMember.get(m.id) ?? { workouts: 0, diets: 0, progress: 0 }
                const active = selected?.id === m.id
                return (
                  <li key={m.id}>
                    <button
                      type="button"
                      className={`pick-btn${active ? ' active' : ''}`}
                      onClick={() => setSelectedId(m.id)}
                    >
                      <Avatar name={m.full_name} size="sm" />
                      <span className="pick-text">
                        <span className="pick-name">{m.full_name}</span>
                        <span className="pick-meta">
                          {c.workouts} workout{c.workouts === 1 ? '' : 's'} · {c.diets} diet{c.diets === 1 ? '' : 's'}
                        </span>
                      </span>
                    </button>
                  </li>
                )
              })}
            </ul>
          )}
        </aside>

        <div className="fitness-detail">
          {!selected ? (
            <div className="card">
              <EmptyState
                icon="dumbbell"
                title="No member selected"
                text="Add an active member first, then assign a workout or diet chart here."
              />
            </div>
          ) : (
            <>
              <div className="card card-pad fitness-member-head">
                <div className="cell-person">
                  <Avatar name={selected.full_name} />
                  <div>
                    <div className="fitness-member-name">{selected.full_name}</div>
                    <div className="cell-sub">
                      {selected.plan_name || 'No plan'} · joined {fmtDate(selected.join_date)} ·{' '}
                      {selected.plan_name ? inr(selected.plan_amount) : '—'}
                    </div>
                  </div>
                </div>
                <div className="row-actions row-actions-wrap">
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAssignmentModal({ kind: 'workout', editing: null })}>
                    <Icon name="plus" size={14} />
                    Workout
                  </button>
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAssignmentModal({ kind: 'diet', editing: null })}>
                    <Icon name="plus" size={14} />
                    Diet chart
                  </button>
                  <button type="button" className="btn btn-primary btn-sm" onClick={() => setProgressModal({ editing: null })}>
                    <Icon name="plus" size={14} />
                    Log measurement
                  </button>
                </div>
              </div>

              <SectionCard icon="dumbbell" title="Workouts" subtitle={`${workouts.length} assigned`}>
                {workouts.length === 0 ? (
                  <EmptyState
                    icon="dumbbell"
                    title="No workout assigned yet"
                    text="Pick a template like “Fat-loss starter” or write a custom plan."
                    action={
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAssignmentModal({ kind: 'workout', editing: null })}>
                        <Icon name="plus" size={14} />
                        Assign workout
                      </button>
                    }
                  />
                ) : (
                  <div className="assignment-list">
                    {workouts.map((a) => (
                      <AssignmentCard
                        key={a.id}
                        assignment={a}
                        editable
                        onEdit={() => setAssignmentModal({ kind: 'workout', editing: a })}
                        onDelete={() => setDeleteAssignmentTarget(a)}
                      />
                    ))}
                  </div>
                )}
              </SectionCard>

              <SectionCard icon="activity" title="Diet charts" subtitle={`${diets.length} assigned`}>
                {diets.length === 0 ? (
                  <EmptyState
                    icon="activity"
                    title="No diet chart assigned yet"
                    text="Use a ready-made veg or non-veg chart, or write one for this member."
                    action={
                      <button type="button" className="btn btn-ghost btn-sm" onClick={() => setAssignmentModal({ kind: 'diet', editing: null })}>
                        <Icon name="plus" size={14} />
                        Assign diet chart
                      </button>
                    }
                  />
                ) : (
                  <div className="assignment-list">
                    {diets.map((a) => (
                      <AssignmentCard
                        key={a.id}
                        assignment={a}
                        editable
                        onEdit={() => setAssignmentModal({ kind: 'diet', editing: a })}
                        onDelete={() => setDeleteAssignmentTarget(a)}
                      />
                    ))}
                  </div>
                )}
              </SectionCard>

              <SectionCard
                icon="chart"
                title="Progress"
                subtitle={`${progress.length} ${progress.length === 1 ? 'measurement' : 'measurements'}`}
                action={
                  <button type="button" className="btn btn-ghost btn-sm" onClick={() => setProgressModal({ editing: null })}>
                    <Icon name="plus" size={14} />
                    Log measurement
                  </button>
                }
              >
                {progress.length === 0 ? (
                  <EmptyState
                    icon="chart"
                    title="No measurements yet"
                    text="Log weight, waist or body fat to start a progress history."
                  />
                ) : (
                  <>
                    <ProgressChart logs={progress} />
                    <div className="table-wrap">
                      <table className="data-table data-table-compact">
                        <thead>
                          <tr>
                            <th>Date</th>
                            <th className="th-right">Weight</th>
                            <th className="th-right">Waist</th>
                            <th className="th-right">Body fat</th>
                            <th className="th-right">Chest</th>
                            <th>Notes</th>
                            <th className="th-right">Actions</th>
                          </tr>
                        </thead>
                        <tbody>
                          {progress.map((log) => (
                            <tr key={log.id}>
                              <td>{fmtDate(log.logged_on)}</td>
                              <td className="th-right">{log.weight_kg != null ? `${log.weight_kg} kg` : '—'}</td>
                              <td className="th-right">{log.waist_cm != null ? log.waist_cm : '—'}</td>
                              <td className="th-right">{log.body_fat_pct != null ? `${log.body_fat_pct}%` : '—'}</td>
                              <td className="th-right">{log.chest_cm != null ? log.chest_cm : '—'}</td>
                              <td className="cell-note">{log.notes || '—'}</td>
                              <td>
                                <div className="row-actions">
                                  <button type="button" className="icon-btn" onClick={() => setProgressModal({ editing: log })} title="Edit" aria-label="Edit measurement">
                                    <Icon name="edit" size={15} />
                                  </button>
                                  <button
                                    type="button"
                                    className="icon-btn icon-btn-danger"
                                    onClick={() => setDeleteProgressTarget(log)}
                                    title="Delete"
                                    aria-label="Delete measurement"
                                  >
                                    <Icon name="trash" size={15} />
                                  </button>
                                </div>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  </>
                )}
              </SectionCard>
            </>
          )}
        </div>
      </div>

      {selected ? (
        <>
          <AssignmentModal
            open={assignmentModal !== null}
            onClose={() => setAssignmentModal(null)}
            memberId={selected.id}
            kind={assignmentModal?.kind ?? 'workout'}
            editing={assignmentModal?.editing ?? null}
          />
          <ProgressModal
            open={progressModal !== null}
            onClose={() => setProgressModal(null)}
            memberId={selected.id}
            editing={progressModal?.editing ?? null}
          />
        </>
      ) : null}

      <ConfirmModal
        open={deleteAssignmentTarget !== null}
        title="Delete this plan?"
        message={<><strong>{deleteAssignmentTarget?.title}</strong> will be removed from the member&apos;s fitness plan.</>}
        confirmLabel="Delete plan"
        busy={deleting}
        onConfirm={() => void confirmDeleteAssignment()}
        onClose={() => setDeleteAssignmentTarget(null)}
      />
      <ConfirmModal
        open={deleteProgressTarget !== null}
        title="Delete this measurement?"
        message={<>The measurement from <strong>{deleteProgressTarget ? fmtDate(deleteProgressTarget.logged_on) : ''}</strong> will be removed.</>}
        confirmLabel="Delete measurement"
        busy={deleting}
        onConfirm={() => void confirmDeleteProgress()}
        onClose={() => setDeleteProgressTarget(null)}
      />
    </div>
  )
}

// ---------------------------------------------------------------------------
// Member view
// ---------------------------------------------------------------------------

function MemberFitness() {
  const { user } = useAuth()
  const { data, deleteProgress } = useData()
  const { t } = useLanguage()
  const { toast } = useToast()
  const [progressModal, setProgressModal] = useState<{ editing: ProgressLog | null } | null>(null)
  const [deleteTarget, setDeleteTarget] = useState<ProgressLog | null>(null)
  const [deleting, setDeleting] = useState(false)

  const member = useMemo<Member | null>(() => {
    if (!data.members.length) return null
    return data.members.find((m) => m.id === user?.memberId) ?? data.members[0]
  }, [data.members, user?.memberId])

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

  if (!member) {
    return (
      <div className="page">
        <PageHead eyebrow="My plan" title={t('Fitness')} subtitle="Your workouts, diet charts and progress." />
        <div className="card">
          <EmptyState
            icon="dumbbell"
            title="Your account isn't linked to a member record yet"
            text="Ask the gym owner to link your account under Settings → Team & access. Your trainer's workouts and diet charts will appear here once linked."
          />
        </div>
      </div>
    )
  }

  const latest = progress[0]

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteProgress(deleteTarget.id)
      toast('Measurement removed')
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
        eyebrow="My plan"
        title={t('Fitness')}
        subtitle="Workouts and diet charts from your trainer, plus your own progress record."
        actions={
          <button type="button" className="btn btn-primary" onClick={() => setProgressModal({ editing: null })}>
            <Icon name="plus" size={16} />
            Log measurement
          </button>
        }
      />

      <div className="stat-grid stat-grid-3">
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Latest weight</span>
            <span className="stat-icon">
              <Icon name="activity" size={17} />
            </span>
          </div>
          <div className="stat-value">{latest?.weight_kg != null ? `${latest.weight_kg} kg` : '—'}</div>
          <div className="stat-sub">{latest ? fmtDate(latest.logged_on) : 'No measurements yet'}</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Workouts</span>
            <span className="stat-icon">
              <Icon name="dumbbell" size={17} />
            </span>
          </div>
          <div className="stat-value">{workouts.length}</div>
          <div className="stat-sub">From your trainer</div>
        </div>
        <div className="stat-card">
          <div className="stat-top">
            <span className="stat-label">Diet charts</span>
            <span className="stat-icon">
              <Icon name="receipt" size={17} />
            </span>
          </div>
          <div className="stat-value">{diets.length}</div>
          <div className="stat-sub">From your trainer</div>
        </div>
      </div>

      <SectionCard icon="dumbbell" title="My workouts" subtitle="Follow these on your gym days">
        {workouts.length === 0 ? (
          <EmptyState icon="dumbbell" title="No workout assigned yet" text="Your trainer will add a workout here soon." />
        ) : (
          <div className="assignment-list">
            {workouts.map((a) => (
              <AssignmentCard key={a.id} assignment={a} editable={false} />
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard icon="activity" title="My diet chart" subtitle="Meal suggestions from your trainer">
        {diets.length === 0 ? (
          <EmptyState icon="activity" title="No diet chart assigned yet" text="Your trainer will add a diet chart here soon." />
        ) : (
          <div className="assignment-list">
            {diets.map((a) => (
              <AssignmentCard key={a.id} assignment={a} editable={false} />
            ))}
          </div>
        )}
      </SectionCard>

      <SectionCard
        icon="chart"
        title="My progress"
        subtitle={`${progress.length} ${progress.length === 1 ? 'measurement' : 'measurements'}`}
        action={
          <button type="button" className="btn btn-ghost btn-sm" onClick={() => setProgressModal({ editing: null })}>
            <Icon name="plus" size={14} />
            Add measurement
          </button>
        }
      >
        {progress.length === 0 ? (
          <EmptyState
            icon="chart"
            title="No measurements yet"
            text="Log your weight, waist or body fat to see your progress over time."
            action={
              <button type="button" className="btn btn-primary btn-sm" onClick={() => setProgressModal({ editing: null })}>
                <Icon name="plus" size={14} />
                Log measurement
              </button>
            }
          />
        ) : (
          <>
            <ProgressChart logs={progress} />
            <ul className="row-list">
              {progress.map((log) => (
                <li key={log.id} className="list-row">
                  <span className="row-main">
                    <span className="row-title">
                      {log.weight_kg != null ? `${log.weight_kg} kg` : 'Measurement'}
                      {log.waist_cm != null ? ` · waist ${log.waist_cm}` : ''}
                      {log.body_fat_pct != null ? ` · fat ${log.body_fat_pct}%` : ''}
                    </span>
                    <span className="row-sub">
                      {fmtDate(log.logged_on)}
                      {log.chest_cm != null ? ` · chest ${log.chest_cm} cm` : ''}
                      {log.notes ? ` · ${log.notes}` : ''}
                    </span>
                  </span>
                  <div className="row-actions">
                    <button type="button" className="icon-btn" onClick={() => setProgressModal({ editing: log })} title="Edit" aria-label="Edit measurement">
                      <Icon name="edit" size={15} />
                    </button>
                    <button type="button" className="icon-btn icon-btn-danger" onClick={() => setDeleteTarget(log)} title="Delete" aria-label="Delete measurement">
                      <Icon name="trash" size={15} />
                    </button>
                  </div>
                </li>
              ))}
            </ul>
          </>
        )}
      </SectionCard>

      <ProgressModal
        open={progressModal !== null}
        onClose={() => setProgressModal(null)}
        memberId={member.id}
        editing={progressModal?.editing ?? null}
      />
      <ConfirmModal
        open={deleteTarget !== null}
        title="Delete this measurement?"
        message={<>The measurement from <strong>{deleteTarget ? fmtDate(deleteTarget.logged_on) : ''}</strong> will be removed.</>}
        confirmLabel="Delete measurement"
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  )
}
