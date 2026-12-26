import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { useAuth } from '../auth/AuthContext'
import { useData } from '../data/DataContext'
import { useLanguage } from '../i18n'
import { Icon } from '../components/Icon'
import { useToast } from '../components/Toast'
import { Alert, Avatar, Badge, EmptyState, PageHead, SectionCard, type Tone } from '../components/ui'
import { reminderMessage, ROLE_LABELS } from '../lib/derive'
import { fmtDate, fmtDateTime, normalizePhone, todayISO, validEmail } from '../lib/format'
import { errorMessage } from '../lib/store/store'
import { DEFAULT_SETTINGS, type Member, type Profile, type Role } from '../lib/types'

const ROLE_TONE: Record<Role, Tone> = { owner: 'green', staff: 'sky', member: 'amber' }

const SAMPLE_MEMBER: Member = {
  id: 0,
  full_name: 'Rituraj Gogoi',
  phone: '9864012345',
  email: null,
  gender: null,
  address: null,
  emergency_contact: null,
  notes: null,
  join_date: todayISO(),
  plan_id: null,
  plan_name: 'Monthly',
  plan_amount: 1200,
  plan_duration_days: 30,
  plan_start: todayISO(),
  plan_end: todayISO(),
  status: 'active',
}

interface SettingsForm {
  gym_name: string
  tagline: string
  address: string
  phone: string
  email: string
  upi_id: string
  upi_name: string
  reminder_template: string
}

function formFromSettings(settings: SettingsForm): SettingsForm {
  return {
    gym_name: settings.gym_name,
    tagline: settings.tagline,
    address: settings.address,
    phone: settings.phone,
    email: settings.email,
    upi_id: settings.upi_id,
    upi_name: settings.upi_name,
    reminder_template: settings.reminder_template,
  }
}

export default function Settings() {
  const { user, refreshUser, mode } = useAuth()
  const { data, updateSettings, updateProfile } = useData()
  const { t } = useLanguage()
  const { toast } = useToast()
  const today = todayISO()

  const [form, setForm] = useState<SettingsForm>(() => formFromSettings(data.settings))
  const [saving, setSaving] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busyProfile, setBusyProfile] = useState<string | null>(null)
  const [teamError, setTeamError] = useState<string | null>(null)

  // Re-sync when fresh settings arrive (for example after a refresh), but keep
  // unsaved edits intact while the user is typing.
  useEffect(() => {
    setForm((prev) => {
      const prevDirty = JSON.stringify(prev) !== JSON.stringify(formFromSettings(data.settings))
      return prevDirty ? prev : formFromSettings(data.settings)
    })
  }, [data.settings])

  const dirty = useMemo(() => JSON.stringify(form) !== JSON.stringify(formFromSettings(data.settings)), [form, data.settings])

  const set = (patch: Partial<SettingsForm>) => setForm((prev) => ({ ...prev, ...patch }))

  const previewMessage = useMemo(() => {
    const sample = data.members.find((m) => m.status === 'active') ?? SAMPLE_MEMBER
    return reminderMessage(form.reminder_template || DEFAULT_SETTINGS.reminder_template, form.gym_name || 'Kaustav Fitness', sample, today)
  }, [form.reminder_template, form.gym_name, data.members, today])

  const resetTemplate = () => set({ reminder_template: DEFAULT_SETTINGS.reminder_template })

  const save = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    const gymName = form.gym_name.trim()
    if (gymName.length < 2) {
      setError('Enter your gym’s name (at least 2 characters).')
      return
    }
    const phone = form.phone.trim()
    if (phone && !normalizePhone(phone)) {
      setError('Enter a valid phone number, or leave it blank.')
      return
    }
    const email = form.email.trim()
    if (email && !validEmail(email)) {
      setError('Enter a valid email address, or leave it blank.')
      return
    }
    const upiId = form.upi_id.trim()
    if (upiId && !/^[\w.\-]{2,}@[a-zA-Z][\w.\-]{1,}$/.test(upiId)) {
      setError('Enter a valid UPI ID like yourgym@upi, or leave it blank to disable UPI QR.')
      return
    }
    const template = form.reminder_template.trim()
    if (!template) {
      setError('The WhatsApp reminder message cannot be empty.')
      return
    }
    if (!template.includes('{name}')) {
      setError('Keep {name} in the reminder message so it greets the member.')
      return
    }
    setSaving(true)
    try {
      const saved = await updateSettings({
        gym_name: gymName,
        tagline: form.tagline.trim(),
        address: form.address.trim(),
        phone: phone ? (normalizePhone(phone) ?? '') : '',
        email,
        upi_id: upiId,
        upi_name: form.upi_name.trim() || gymName,
        reminder_template: template,
      })
      setForm(formFromSettings(saved))
      toast('Gym settings saved')
    } catch (e) {
      setError(errorMessage(e))
    } finally {
      setSaving(false)
    }
  }

  const handleReset = () => {
    setForm(formFromSettings(data.settings))
    setError(null)
  }

  const profiles = useMemo(() => {
    const order: Record<Role, number> = { owner: 0, staff: 1, member: 2 }
    return [...data.profiles].sort((a, b) => order[a.role] - order[b.role] || (a.full_name || '').localeCompare(b.full_name || ''))
  }, [data.profiles])

  const deletionRequests = profiles.filter((p) => p.deletion_requested_at)

  const patchProfile = async (profile: Profile, patch: { role?: Role; member_id?: number | null; deletion_requested_at?: string | null }, successText: string) => {
    setTeamError(null)
    setBusyProfile(profile.user_id)
    try {
      await updateProfile(profile.user_id, patch)
      toast(successText)
      if (profile.user_id === user?.id && mode === 'remote' && patch.role) {
        await refreshUser()
      }
    } catch (e) {
      setTeamError(errorMessage(e))
      toast(errorMessage(e), 'error')
    } finally {
      setBusyProfile(null)
    }
  }

  const sortedMembers = useMemo(() => [...data.members].sort((a, b) => a.full_name.localeCompare(b.full_name)), [data.members])
  const linkedElsewhere = useMemo(() => {
    const map = new Map<number, string>()
    for (const p of data.profiles) {
      if (p.member_id != null) map.set(p.member_id, p.full_name || p.email || 'Another account')
    }
    return map
  }, [data.profiles])

  return (
    <div className="page">
      <PageHead
        eyebrow="Admin"
        title={t('Settings')}
        subtitle="Gym profile, UPI payments, WhatsApp reminder wording and team access."
      />

      <div className="settings-layout">
        <form className="settings-main" onSubmit={save} noValidate>
          <SectionCard
            icon="settings"
            title="Gym profile"
            subtitle="Shown on receipts, the login page and payment reminders."
          >
            {error ? (
              <Alert tone="error">{error}</Alert>
            ) : null}
            <div className="form">
              <div className="field-row">
                <div className="field">
                  <label className="label" htmlFor="set-gym-name">
                    Gym name
                  </label>
                  <input
                    id="set-gym-name"
                    className="input"
                    value={form.gym_name}
                    onChange={(e) => set({ gym_name: e.target.value })}
                    placeholder="Kaustav Fitness"
                    maxLength={60}
                  />
                </div>
                <div className="field">
                  <label className="label" htmlFor="set-tagline">
                    Tagline
                  </label>
                  <input
                    id="set-tagline"
                    className="input"
                    value={form.tagline}
                    onChange={(e) => set({ tagline: e.target.value })}
                    placeholder="Strength for every body."
                    maxLength={80}
                  />
                </div>
              </div>

              <div className="field">
                <label className="label" htmlFor="set-address">
                  Address
                </label>
                <input
                  id="set-address"
                  className="input"
                  value={form.address}
                  onChange={(e) => set({ address: e.target.value })}
                  placeholder="Chapakhowa, Sadiya, Assam"
                  maxLength={160}
                />
              </div>

              <div className="field-row">
                <div className="field">
                  <label className="label" htmlFor="set-phone">
                    Phone
                  </label>
                  <input
                    id="set-phone"
                    className="input"
                    inputMode="tel"
                    value={form.phone}
                    onChange={(e) => set({ phone: e.target.value })}
                    placeholder="98640 12345"
                    maxLength={20}
                  />
                </div>
                <div className="field">
                  <label className="label" htmlFor="set-email">
                    Email
                  </label>
                  <input
                    id="set-email"
                    className="input"
                    type="email"
                    value={form.email}
                    onChange={(e) => set({ email: e.target.value })}
                    placeholder="hello@kaustavfitness.in"
                    maxLength={120}
                  />
                </div>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            icon="qr"
            title="UPI payments"
            subtitle="Used for the UPI QR code and the “Pay via UPI” button."
          >
            <div className="form">
              <div className="field-row">
                <div className="field">
                  <label className="label" htmlFor="set-upi-id">
                    UPI ID (VPA)
                  </label>
                  <input
                    id="set-upi-id"
                    className="input"
                    value={form.upi_id}
                    onChange={(e) => set({ upi_id: e.target.value.replace(/\s+/g, '') })}
                    placeholder="kaustavfitness@upi"
                    autoCapitalize="none"
                    spellCheck={false}
                  />
                  <div className="field-hint">Members scan the QR or tap the UPI button. Leave blank to hide UPI QR.</div>
                </div>
                <div className="field">
                  <label className="label" htmlFor="set-upi-name">
                    Payee name on UPI
                  </label>
                  <input
                    id="set-upi-name"
                    className="input"
                    value={form.upi_name}
                    onChange={(e) => set({ upi_name: e.target.value })}
                    placeholder="Kaustav Fitness"
                    maxLength={60}
                  />
                  <div className="field-hint">Usually the name registered on the UPI account.</div>
                </div>
              </div>
            </div>
            <div className="note-card note-card-tight">
              <Icon name="shield" size={17} />
              <div>
                <strong>Payments go straight to your bank.</strong>
                <p>Fitness Khata never holds your money. UPI links open the member’s own UPI app and pay your VPA directly.</p>
              </div>
            </div>
          </SectionCard>

          <SectionCard
            icon="chat"
            title="WhatsApp reminder message"
            subtitle="Used for due, expiring and absent member reminders."
            action={
              <button type="button" className="btn btn-ghost btn-sm" onClick={resetTemplate}>
                <Icon name="refresh" size={14} />
                Reset to default
              </button>
            }
          >
            <div className="form">
              <div className="field">
                <label className="label" htmlFor="set-template">
                  Reminder wording
                </label>
                <textarea
                  id="set-template"
                  className="input"
                  rows={3}
                  value={form.reminder_template}
                  onChange={(e) => set({ reminder_template: e.target.value })}
                  placeholder={DEFAULT_SETTINGS.reminder_template}
                  maxLength={500}
                />
                <div className="field-hint">
                  Placeholders: <code>{'{name}'}</code> member’s first name, <code>{'{gym}'}</code> gym name, <code>{'{end}'}</code>{' '}
                  plan end date, <code>{'{amount}'}</code> due or plan amount.
                </div>
              </div>
              <div className="template-preview">
                <div className="eyebrow">Preview</div>
                <p>{previewMessage}</p>
              </div>
            </div>
          </SectionCard>

          <div className={`save-bar${dirty ? ' save-bar-dirty' : ''}`}>
            <span className="save-bar-text">
              {dirty ? 'You have unsaved changes.' : 'All changes are saved.'}
            </span>
            <div className="row-actions">
              {dirty ? (
                <button type="button" className="btn btn-ghost" onClick={handleReset} disabled={saving}>
                  Discard
                </button>
              ) : null}
              <button type="submit" className="btn btn-primary" disabled={saving || !dirty}>
                <Icon name="check" size={16} />
                {saving ? 'Saving…' : t('Save')}
              </button>
            </div>
          </div>
        </form>

        <aside className="settings-side">
          <SectionCard
            icon="shield"
            title="Team & access"
            subtitle={mode === 'demo' ? 'Demo team — roles are sample data' : 'Who can open this gym and what they can do'}
          >
            {teamError ? <Alert tone="error">{teamError}</Alert> : null}
            {deletionRequests.length > 0 ? (
              <Alert tone="warn">
                {deletionRequests.length} {deletionRequests.length === 1 ? 'account has' : 'accounts have'} requested data deletion. Settle
                dues and export anything you need, then mark the request handled.
              </Alert>
            ) : null}

            {profiles.length === 0 ? (
              <EmptyState
                icon="users"
                title="No team accounts yet"
                text="When staff or members create an account, they will appear here for you to set roles and link member profiles."
              />
            ) : (
              <ul className="team-list">
                {profiles.map((profile) => {
                  const isSelf = profile.user_id === user?.id
                  const busy = busyProfile === profile.user_id
                  const linkedName = profile.member_id != null ? sortedMembers.find((m) => m.id === profile.member_id)?.full_name : null
                  const memberMissing = profile.member_id != null && !linkedName
                  return (
                    <li key={profile.user_id} className={`team-item${profile.deletion_requested_at ? ' team-item-alert' : ''}`}>
                      <div className="team-head">
                        <Avatar name={profile.full_name || profile.email || '?'} size="sm" />
                        <div className="team-who">
                          <div className="row-title">
                            {profile.full_name || 'Unnamed account'} {isSelf ? <span className="you-tag">You</span> : null}
                          </div>
                          <div className="row-sub">{profile.email || 'No email'}</div>
                        </div>
                        <Badge tone={ROLE_TONE[profile.role]}>{t(ROLE_LABELS[profile.role])}</Badge>
                      </div>

                      <div className="team-controls">
                        <label className="team-field">
                          <span className="label">Role</span>
                          <select
                            className="input input-compact"
                            value={profile.role}
                            disabled={busy}
                            onChange={(e) => {
                              const next = e.target.value as Role
                              if (next === profile.role) return
                              void patchProfile(
                                profile,
                                { role: next },
                                `${profile.full_name || 'Account'} is now ${ROLE_LABELS[next].toLowerCase()}`,
                              )
                            }}
                          >
                            <option value="owner">Owner</option>
                            <option value="staff">Staff</option>
                            <option value="member">Member</option>
                          </select>
                        </label>

                        <label className="team-field">
                          <span className="label">Linked member</span>
                          <select
                            className="input input-compact"
                            value={profile.member_id ?? ''}
                            disabled={busy}
                            onChange={(e) => {
                              const value = e.target.value
                              const memberId = value ? Number(value) : null
                              if (memberId === (profile.member_id ?? null)) return
                              void patchProfile(
                                profile,
                                { member_id: memberId },
                                memberId
                                  ? `${profile.full_name || 'Account'} linked to ${sortedMembers.find((m) => m.id === memberId)?.full_name ?? 'member'}`
                                  : `${profile.full_name || 'Account'} unlinked from member record`,
                              )
                            }}
                          >
                            <option value="">Not linked</option>
                            {memberMissing ? <option value={profile.member_id ?? ''}>Member #{profile.member_id} (removed)</option> : null}
                            {sortedMembers.map((m) => {
                              const owner = linkedElsewhere.get(m.id)
                              const takenByOther = owner && owner !== (profile.full_name || profile.email)
                              return (
                                <option key={m.id} value={m.id}>
                                  {m.full_name} · {m.plan_name || 'No plan'}
                                  {takenByOther ? ` (linked to ${owner})` : ''}
                                </option>
                              )
                            })}
                          </select>
                        </label>
                      </div>

                      {profile.deletion_requested_at ? (
                        <div className="team-alert">
                          <span>
                            <Icon name="alert" size={14} /> Deletion requested {fmtDateTime(profile.deletion_requested_at)}
                          </span>
                          <button
                            type="button"
                            className="btn btn-ghost btn-sm"
                            disabled={busy}
                            onClick={() =>
                              void patchProfile(profile, { deletion_requested_at: null }, 'Deletion request marked handled')
                            }
                          >
                            Mark handled
                          </button>
                        </div>
                      ) : null}
                    </li>
                  )
                })}
              </ul>
            )}

            <div className="side-note">
              <Icon name="info" size={15} />
              <span>
                {mode === 'demo'
                  ? 'Demo profiles are sample data. In a live gym, the first account becomes the owner and new sign-ups start as members until you promote or link them here.'
                  : 'New sign-ups start as members with no access to gym records until you link them to a member profile, promote them to staff, or make them an owner.'}
              </span>
            </div>
          </SectionCard>

          <SectionCard icon="lock" title="Account" subtitle="Your sign-in on this device">
            <dl className="detail-grid">
              <div>
                <dt>Name</dt>
                <dd>{user?.name || '—'}</dd>
              </div>
              <div>
                <dt>Email</dt>
                <dd>{user?.email || '—'}</dd>
              </div>
              <div>
                <dt>Role</dt>
                <dd>
                  <Badge tone={ROLE_TONE[user?.role ?? 'member']}>{t(ROLE_LABELS[user?.role ?? 'member'])}</Badge>
                </dd>
              </div>
              <div>
                <dt>Mode</dt>
                <dd>{mode === 'demo' ? 'Demo (local only)' : 'Online account'}</dd>
              </div>
              {user?.deletionRequestedAt ? (
                <div className="detail-wide">
                  <dt>Data deletion</dt>
                  <dd>Requested {fmtDate(user.deletionRequestedAt.slice(0, 10))}</dd>
                </div>
              ) : null}
            </dl>
          </SectionCard>
        </aside>
      </div>
    </div>
  )
}
