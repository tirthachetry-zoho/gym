import { useState } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { useData } from '../data/DataContext'
import { useLanguage } from '../i18n'
import { LogoMark } from '../components/Brand'
import { Icon, type IconName } from '../components/Icon'
import { useToast } from '../components/Toast'
import { Avatar, Badge, ConfirmModal, PageHead, SectionCard, Alert } from '../components/ui'
import { useInstallPrompt } from '../hooks/useInstallPrompt'
import { ROLE_LABELS } from '../lib/derive'
import { fmtDate } from '../lib/format'

const LANG_OPTIONS: { id: 'en' | 'hi'; label: string }[] = [
  { id: 'en', label: 'English' },
  { id: 'hi', label: 'हिन्दी' },
]

const ABOUT_FEATURES: { icon: IconName; title: string; text: string }[] = [
  { icon: 'wallet', title: 'UPI QR + receipts', text: 'Fees, UPI QR codes and receipt printouts.' },
  { icon: 'clock', title: 'Attendance', text: 'Check-ins with automatic sync.' },
  { icon: 'refresh', title: 'Reminders', text: 'WhatsApp wording for dues and follow-ups.' },
  { icon: 'wifiOff', title: 'Works offline', text: 'Local snapshot with queued check-ins.' },
  { icon: 'shield', title: 'Private by design', text: 'Role-based access and RLS on the backend.' },
  { icon: 'chart', title: 'Reports', text: 'Collections, expenses and member mix.' },
]

export default function More() {
  const { user, signOut, mode } = useAuth()
  const { data, online, offline, usingCache, pendingCheckins, refreshing, refresh, resetDemo } = useData()
  const { t, lang, setLang } = useLanguage()
  const { toast } = useToast()
  const navigate = useNavigate()

  const [confirmReset, setConfirmReset] = useState(false)

  const install = useInstallPrompt()

  if (!user) return null

  const roleLabel = t(ROLE_LABELS[user.role] ?? user.role)

  const handleSignOut = async () => {
    await signOut()
    toast('Signed out')
    navigate('/login', { replace: true })
  }

  return (
    <div className="page">
      <PageHead
        eyebrow="Workspace"
        title={t('More')}
        subtitle="Language, install, offline sync, your account and about Kaustav Fitness."
      />

      <div className="two-col">
        <SectionCard
          icon="languages"
          title="Language"
          subtitle="Choose the language for menus and key labels. Saved on this device."
        >
          <div className="choice-grid" role="radiogroup" aria-label="Language">
            {LANG_OPTIONS.map((option) => (
              <button
                key={option.id}
                type="button"
                role="radio"
                aria-checked={lang === option.id}
                className={`choice-btn${lang === option.id ? ' choice-btn-active' : ''}`}
                onClick={() => setLang(option.id)}
              >
                <span className="choice-label">{option.label}</span>
                <span className="choice-check">{lang === option.id ? '✓' : ''}</span>
              </button>
            ))}
          </div>
        </SectionCard>

        <SectionCard
          icon="smartphone"
          title="Install app"
          subtitle="Kaustav Fitness can run as an installed PWA, like a phone app."
        >
          {install.installed ? (
            <Alert tone="success">Kaustav Fitness is installed as an app on this device.</Alert>
          ) : null}
          {install.canPrompt ? (
            <button
              type="button"
              className="btn btn-primary"
              onClick={async () => {
                const outcome = await install.promptInstall()
                if (outcome === 'accepted') toast('Kaustav Fitness installed')
                else toast('Install was cancelled', 'info')
              }}
            >
              <Icon name="smartphone" size={16} />
              Install Kaustav Fitness
            </button>
          ) : null}
          {install.canIosInstall ? (
            <p className="hint">On iPhone or iPad, tap the Share button, then choose “Add to Home Screen”.</p>
          ) : null}
          <p className="hint">
            After the app is opened once, it works offline. The service worker only caches the app shell; gym data
            is stored in this device or in the gym backend.
          </p>
        </SectionCard>

        <SectionCard
          icon="wifi"
          title="Offline & sync"
          subtitle="What happens to queued check-ins when the network drops."
        >
          <dl className="detail-grid">
            <div>
              <dt>Connection</dt>
              <dd>{online ? 'Online' : 'Offline'}{offline && pendingCheckins > 0 ? ' · data may come from cache' : ''}</dd>
            </div>
            <div>
              <dt>Check-ins waiting to sync</dt>
              <dd>{pendingCheckins}</dd>
            </div>
            <div>
              <dt>Using cached data</dt>
              <dd>{usingCache ? 'Yes' : 'No'}</dd>
            </div>
          </dl>
          <button
            type="button"
            className="btn btn-ghost"
            onClick={() => void refresh()}
            disabled={!online || refreshing || pendingCheckins === 0}
          >
            <Icon name="refresh" size={16} />
            {refreshing ? 'Syncing…' : 'Sync now'}
          </button>
          <p className="hint">Check-ins you add while offline are queued on this device and sent to the gym when the connection returns.</p>
        </SectionCard>

        <SectionCard
          icon="info"
          title="About Kaustav Fitness"
          subtitle="Version 2.0.0 · made for Indian gyms"
        >
          <div className="about-row">
            <LogoMark size={36} />
            <div>
              <div className="row-title">Kaustav Fitness</div>
              <div className="row-sub">{data.settings.tagline || 'Strength for every body.'}</div>
            </div>
          </div>
          <ul className="about-list">
            {ABOUT_FEATURES.map((feature) => (
              <li key={feature.title}>
                <span className="about-icon">
                  <Icon name={feature.icon} size={15} />
                </span>
                <div>
                  <div className="row-title">{feature.title}</div>
                  <div className="row-sub">{feature.text}</div>
                </div>
              </li>
            ))}
          </ul>
          <p className="hint">
            Privacy notice is at <Link to="/privacy" className="text-link">/privacy</Link>.
          </p>
        </SectionCard>
      </div>

      {mode === 'demo' ? (
        <SectionCard
          icon="refresh"
          title="Demo data"
          subtitle="Everything in demo mode lives only on this device."
        >
          <p className="hint">
            Resetting the demo restores the original sample gym data for the chosen role.
          </p>
          <button type="button" className="btn btn-ghost" onClick={() => setConfirmReset(true)}>
            <Icon name="refresh" size={16} />
            Reset demo data
          </button>
        </SectionCard>
      ) : null}

      <SectionCard
        icon="lock"
        title="Account"
        subtitle="Your sign-in on this device"
      >
        <div className="account-row">
          <Avatar name={user.name} size="lg" />
          <div className="account-who">
            <div className="row-title">{user.name}</div>
            <div className="row-sub">{user.email || 'No email'}</div>
            <div className="row-sub">
              <Badge tone={user.role === 'owner' ? 'green' : user.role === 'staff' ? 'sky' : 'amber'}>{roleLabel}</Badge>
            </div>
          </div>
        </div>
        {user.deletionRequestedAt ? (
          <Alert tone="warn">
            A data deletion request was recorded for your account on {fmtDate(user.deletionRequestedAt.slice(0, 10))}.
            The gym owner will process it.
          </Alert>
        ) : null}
        <div className="row-actions">
          <Link to="/app/privacy" className="btn btn-ghost btn-sm">
            <Icon name="shield" size={14} />
            Privacy
          </Link>
          <button type="button" className="btn btn-danger" onClick={() => void handleSignOut()}>
            <Icon name="logout" size={16} />
            Sign out
          </button>
        </div>
      </SectionCard>

      <ConfirmModal
        open={confirmReset}
        title="Reset demo data"
        message="This restores the original sample members, payments, plans and check-ins for every demo role. Any changes you made will be lost. Continue?"
        confirmLabel="Reset demo"
        onClose={() => setConfirmReset(false)}
        onConfirm={() => {
          resetDemo()
          setConfirmReset(false)
          toast('Demo data reset')
        }}
      />
    </div>
  )
}
