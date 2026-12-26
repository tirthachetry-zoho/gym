import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useSearchParams } from 'react-router-dom'
import { useData } from '../data/DataContext'
import { useLanguage } from '../i18n'
import { Icon } from '../components/Icon'
import { useToast } from '../components/Toast'
import { Avatar, Badge, ConfirmModal, EmptyState, Modal, PageHead, type Tone } from '../components/ui'
import { fmtDate, fmtDateTime, normalizePhone, todayISO, waLink } from '../lib/format'
import { errorMessage } from '../lib/store/store'
import { ENQUIRY_INTERESTS, type Enquiry, type EnquiryStatus, type EnquiryTime } from '../lib/types'

type EnqFilter = 'all' | EnquiryStatus

const STATUS_META: Record<EnquiryStatus, { label: string; tone: Tone }> = {
  new: { label: 'New', tone: 'amber' },
  contacted: { label: 'Contacted', tone: 'sky' },
  joined: { label: 'Joined', tone: 'green' },
  closed: { label: 'Closed', tone: 'slate' },
}

const TIME_LABEL: Record<EnquiryTime, string> = {
  morning: 'Morning',
  evening: 'Evening',
  flexible: 'Flexible',
}

const FILTERS: { id: EnqFilter; label: string }[] = [
  { id: 'all', label: 'All' },
  { id: 'new', label: 'New' },
  { id: 'contacted', label: 'Contacted' },
  { id: 'joined', label: 'Joined' },
  { id: 'closed', label: 'Closed' },
]

export default function Enquiries() {
  const { data, addEnquiry, updateEnquiry, deleteEnquiry } = useData()
  const { t } = useLanguage()
  const { toast } = useToast()
  const [searchParams, setSearchParams] = useSearchParams()
  const today = todayISO()

  const [filter, setFilter] = useState<EnqFilter>('all')
  const [addOpen, setAddOpen] = useState(false)
  const [deleteTarget, setDeleteTarget] = useState<Enquiry | null>(null)
  const [deleting, setDeleting] = useState(false)

  // Add form state
  const [name, setName] = useState('')
  const [phone, setPhone] = useState('')
  const [interest, setInterest] = useState(ENQUIRY_INTERESTS[0])
  const [preferred, setPreferred] = useState<EnquiryTime>('flexible')
  const [followUp, setFollowUp] = useState(today)
  const [message, setMessage] = useState('')
  const [formError, setFormError] = useState<string | null>(null)
  const [saving, setSaving] = useState(false)

  useEffect(() => {
    if (searchParams.get('add') === '1') {
      openAdd()
      const next = new URLSearchParams(searchParams)
      next.delete('add')
      setSearchParams(next, { replace: true })
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [searchParams])

  function openAdd() {
    setName('')
    setPhone('')
    setInterest(ENQUIRY_INTERESTS[0])
    setPreferred('flexible')
    setFollowUp(today)
    setMessage('')
    setFormError(null)
    setAddOpen(true)
  }

  const counts = useMemo(() => {
    const c: Record<EnqFilter, number> = { all: data.enquiries.length, new: 0, contacted: 0, joined: 0, closed: 0 }
    for (const e of data.enquiries) c[e.status] += 1
    return c
  }, [data.enquiries])

  const rows = useMemo(
    () =>
      data.enquiries
        .filter((e) => filter === 'all' || e.status === filter)
        .sort((a, b) => b.created_at.localeCompare(a.created_at)),
    [data.enquiries, filter],
  )

  const overdue = (e: Enquiry) => e.follow_up_on && e.follow_up_on < today && (e.status === 'new' || e.status === 'contacted')

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setFormError(null)
    if (name.trim().length < 2) {
      setFormError('Enter the visitor’s name.')
      return
    }
    const cleanPhone = normalizePhone(phone)
    if (!cleanPhone) {
      setFormError('Enter a valid phone number (10 digits for India).')
      return
    }
    setSaving(true)
    try {
      await addEnquiry({
        name: name.trim(),
        phone: cleanPhone,
        interest,
        preferred_time: preferred,
        message: message.trim() || null,
        follow_up_on: followUp || null,
      })
      toast(`${name.trim()} added to enquiries`)
      setAddOpen(false)
    } catch (e) {
      setFormError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  const setStatus = async (enquiry: Enquiry, status: EnquiryStatus) => {
    try {
      await updateEnquiry(enquiry.id, { status, follow_up_on: status === 'joined' || status === 'closed' ? null : enquiry.follow_up_on })
      toast(`${enquiry.name} marked ${STATUS_META[status].label.toLowerCase()}`)
    } catch (e) {
      toast(errorMessage(e), 'error')
    }
  }

  const setFollowUpDate = async (enquiry: Enquiry, date: string) => {
    try {
      await updateEnquiry(enquiry.id, { follow_up_on: date || null })
    } catch (e) {
      toast(errorMessage(e), 'error')
    }
  }

  const confirmDelete = async () => {
    if (!deleteTarget) return
    setDeleting(true)
    try {
      await deleteEnquiry(deleteTarget.id)
      toast('Enquiry removed')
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
        eyebrow="Front desk"
        title={t('Enquiries')}
        subtitle="Track walk-ins and phone enquiries until they join."
        actions={
          <button type="button" className="btn btn-primary" onClick={openAdd}>
            <Icon name="plus" size={16} />
            {t('New enquiry')}
          </button>
        }
      />

      <div className="filter-pills filter-pills-row" role="tablist" aria-label="Filter enquiries">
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

      {rows.length === 0 ? (
        <div className="card">
          <EmptyState
            icon="clipboard"
            title={data.enquiries.length === 0 ? 'No enquiries yet' : 'No enquiries in this view'}
            text={
              data.enquiries.length === 0
                ? 'When someone asks about membership, timings or a free trial, note it here and follow up.'
                : 'Try a different status filter.'
            }
            action={
              <button type="button" className="btn btn-primary" onClick={openAdd}>
                <Icon name="plus" size={16} />
                New enquiry
              </button>
            }
          />
        </div>
      ) : (
        <div className="enquiry-grid">
          {rows.map((enquiry) => (
            <article key={enquiry.id} className="card card-pad enquiry-card">
              <div className="enquiry-head">
                <Avatar name={enquiry.name} />
                <div className="enquiry-title-wrap">
                  <div className="enquiry-name">{enquiry.name}</div>
                  <div className="enquiry-phone">{enquiry.phone}</div>
                </div>
                <Badge tone={STATUS_META[enquiry.status].tone}>{STATUS_META[enquiry.status].label}</Badge>
              </div>

              <div className="enquiry-tags">
                <Badge tone="slate">{enquiry.interest}</Badge>
                <Badge tone="slate">{TIME_LABEL[enquiry.preferred_time]}</Badge>
                <span className="muted small">Asked {fmtDateTime(enquiry.created_at)}</span>
              </div>

              {enquiry.message ? <p className="enquiry-message">“{enquiry.message}”</p> : null}

              <div className="enquiry-meta">
                <label className="enquiry-followup">
                  <span className="eyebrow">Follow up</span>
                  <input
                    type="date"
                    className={`input input-compact${overdue(enquiry) ? ' input-overdue' : ''}`}
                    value={enquiry.follow_up_on || ''}
                    onChange={(e) => void setFollowUpDate(enquiry, e.target.value)}
                  />
                </label>
                {enquiry.follow_up_on ? (
                  <span className={`followup-note${overdue(enquiry) ? ' overdue' : enquiry.follow_up_on === today ? ' today' : ''}`}>
                    {overdue(enquiry)
                      ? `Overdue since ${fmtDate(enquiry.follow_up_on)}`
                      : enquiry.follow_up_on === today
                        ? 'Follow up today'
                        : `On ${fmtDate(enquiry.follow_up_on)}`}
                  </span>
                ) : (
                  <span className="followup-note">No follow-up date</span>
                )}
              </div>

              <div className="enquiry-actions">
                <a className="btn btn-ghost btn-sm" href={`tel:+91${enquiry.phone}`}>
                  <Icon name="phone" size={14} />
                  Call
                </a>
                <a
                  className="btn btn-ghost btn-sm"
                  href={waLink(
                    enquiry.phone,
                    `Namaste ${enquiry.name.split(/\s+/)[0]}, this is ${data.settings.gym_name}. Thank you for your enquiry about ${enquiry.interest.toLowerCase()}. Would you like to visit for a free trial?`,
                  )}
                  target="_blank"
                  rel="noreferrer"
                >
                  <Icon name="chat" size={14} />
                  WhatsApp
                </a>
                <select
                  className="input input-compact enquiry-status"
                  value={enquiry.status}
                  onChange={(e) => void setStatus(enquiry, e.target.value as EnquiryStatus)}
                  aria-label={`Status for ${enquiry.name}`}
                >
                  {(Object.keys(STATUS_META) as EnquiryStatus[]).map((s) => (
                    <option key={s} value={s}>
                      {STATUS_META[s].label}
                    </option>
                  ))}
                </select>
                <button
                  type="button"
                  className="icon-btn icon-btn-danger"
                  onClick={() => setDeleteTarget(enquiry)}
                  title="Delete enquiry"
                  aria-label={`Delete enquiry from ${enquiry.name}`}
                >
                  <Icon name="trash" size={16} />
                </button>
              </div>
            </article>
          ))}
        </div>
      )}

      <Modal
        open={addOpen}
        onClose={() => setAddOpen(false)}
        title="New enquiry"
        subtitle="Note down a walk-in or phone enquiry so nobody is forgotten."
        size="md"
        footer={
          <>
            <button type="button" className="btn btn-ghost" onClick={() => setAddOpen(false)} disabled={saving}>
              Cancel
            </button>
            <button type="submit" form="enquiry-form" className="btn btn-primary" disabled={saving}>
              {saving ? 'Saving…' : 'Save enquiry'}
            </button>
          </>
        }
      >
        <form id="enquiry-form" className="form" onSubmit={submit} noValidate>
          {formError ? (
            <div className="alert alert-error" role="alert">
              <Icon name="alertCircle" size={17} />
              <div className="alert-body">{formError}</div>
            </div>
          ) : null}
          <div className="field-row">
            <div className="field">
              <label className="label" htmlFor="enq-name">
                Name
              </label>
              <input id="enq-name" className="input" value={name} onChange={(e) => setName(e.target.value)} placeholder="Bhaskar Nath" />
            </div>
            <div className="field">
              <label className="label" htmlFor="enq-phone">
                Phone
              </label>
              <input
                id="enq-phone"
                className="input"
                inputMode="tel"
                value={phone}
                onChange={(e) => setPhone(e.target.value)}
                placeholder="98640 12345"
              />
            </div>
          </div>
          <div className="field-row">
            <div className="field">
              <label className="label" htmlFor="enq-interest">
                Interested in
              </label>
              <select id="enq-interest" className="input" value={interest} onChange={(e) => setInterest(e.target.value)}>
                {ENQUIRY_INTERESTS.map((i) => (
                  <option key={i} value={i}>
                    {i}
                  </option>
                ))}
              </select>
            </div>
            <div className="field">
              <label className="label" htmlFor="enq-time">
                Preferred time
              </label>
              <select id="enq-time" className="input" value={preferred} onChange={(e) => setPreferred(e.target.value as EnquiryTime)}>
                <option value="morning">Morning</option>
                <option value="evening">Evening</option>
                <option value="flexible">Flexible</option>
              </select>
            </div>
          </div>
          <div className="field">
            <label className="label" htmlFor="enq-followup">
              Follow up on
            </label>
            <input id="enq-followup" type="date" className="input" value={followUp} onChange={(e) => setFollowUp(e.target.value)} />
          </div>
          <div className="field">
            <label className="label" htmlFor="enq-message">
              Note (optional)
            </label>
            <textarea
              id="enq-message"
              className="input"
              rows={3}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder="Looking for weight loss, asked about evening batch…"
              maxLength={500}
            />
          </div>
        </form>
      </Modal>

      <ConfirmModal
        open={deleteTarget !== null}
        title="Delete enquiry?"
        message={
          <>
            The enquiry from <strong>{deleteTarget?.name}</strong> will be removed permanently.
          </>
        }
        confirmLabel="Delete enquiry"
        busy={deleting}
        onConfirm={() => void confirmDelete()}
        onClose={() => setDeleteTarget(null)}
      />
    </div>
  )
}
