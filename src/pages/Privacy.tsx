import { useState, type ReactNode } from 'react'
import { Link, useLocation } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { useData } from '../data/DataContext'
import { LogoMark } from '../components/Brand'
import { Icon, type IconName } from '../components/Icon'
import { Alert, ConfirmModal, PageHead, SectionCard } from '../components/ui'
import { fmtDate } from '../lib/format'
import { errorMessage } from '../lib/store/store'

function PolicyCard({ icon, title, children }: { icon: IconName; title: string; children: ReactNode }) {
  return (
    <SectionCard icon={icon} title={title}>
      {children}
    </SectionCard>
  )
}

const DATA_LIST = [
  'Account details: your name, email and a password handled by the sign-in provider.',
  'Gym records: member names, phone numbers, email addresses, addresses, gender, emergency contacts and notes.',
  'Gym profile: name, tagline, address, phone, email and UPI ID.',
  'Payments: amount, method, receipt number, plan period and note.',
  'Check-ins: member, date and source.',
  'Plans, assignments and fitness data: workout and diet charts, plus progress measurements such as weight, waist and body fat.',
  'Enquiries, expenses and team profiles.',
]

export default function Privacy() {
  const { user, mode, requestDeletion } = useAuth()
  const { data } = useData()
  const location = useLocation()
  const inApp = location.pathname.startsWith('/app')

  const [confirmOpen, setConfirmOpen] = useState(false)
  const [busy, setBusy] = useState(false)
  const [requested, setRequested] = useState(false)

  const canRequest = Boolean(user) && !user?.deletionRequestedAt
  const alreadyRequested = Boolean(user?.deletionRequestedAt)
  const requestedAt = user?.deletionRequestedAt ?? null

  const confirmRequest = async () => {
    if (!user) return
    setBusy(true)
    try {
      const result = await requestDeletion()
      if (result.ok) {
        setRequested(true)
        setConfirmOpen(false)
        return
      }
      window.alert(result.error ?? 'Could not request deletion.')
    } catch (e) {
      window.alert(errorMessage(e))
    } finally {
      setBusy(false)
    }
  }

  const policy = (
    <>
      <PolicyCard icon="info" title="Overview">
        <p className="muted">
          Kaustav Fitness is a gym management khata used by gym owners, staff and members. This notice explains
          what data the app stores, why, who can see it, and how to ask for deletion.
        </p>
      </PolicyCard>

      <PolicyCard icon="card" title="What we collect">
        <ul className="plain-list">
          {DATA_LIST.map((item) => (
            <li key={item}>{item}</li>
          ))}
        </ul>
        <p className="hint">
          In demo mode everything is stored in your browser only and never reaches a server.
        </p>
      </PolicyCard>

      <PolicyCard icon="shield" title="How we use it">
        <p className="muted">
          The app uses your data to run the gym: match payments to members and plans, show attendance, send
          prefilled reminder messages through the member&apos;s own WhatsApp app, print receipts, build reports
          and keep fitness plans and progress for members. We do not sell data, show ads or use analytics
          trackers.
        </p>
      </PolicyCard>

      <PolicyCard icon="users" title="Who can see it">
        <ul className="plain-list">
          <li>Owners can see all gym data.</li>
          <li>Staff can see members, payments, check-ins, plans and fitness data, but not expenses, enquiries, team profiles or settings.</li>
          <li>Members can see only their own record, their payments, check-ins, workouts, diet charts and progress, plus active plans.</li>
          <li>Online data is stored in the AWS Amplify backend (Mumbai region, ap-south-1) with row level security enforced by database policies.</li>
        </ul>
      </PolicyCard>

      <PolicyCard icon="wallet" title="Payments and UPI">
        <p className="muted">
          Kaustav Fitness never holds your money. UPI QR codes and VPA links open your own UPI app, and the
          payment goes straight to the gym&apos;s bank account.
        </p>
      </PolicyCard>

      <PolicyCard icon="lock" title="Storage and security">
        <p className="muted">
          Data is sent over HTTPS. Passwords are handled by the sign-in provider. Signed-in users get a local
          offline snapshot in this browser; signing out clears that cache for online accounts. Demo mode data
          can be cleared from the browser at any time.
        </p>
      </PolicyCard>

      <PolicyCard icon="refresh" title="Retention and deletion">
        <p className="muted">
          The gym owner decides how long gym records are kept. Members can request deletion of their personal
          data using the button below, or ask the front desk. Financial records may be retained as required.
        </p>
      </PolicyCard>

      <PolicyCard icon="calendar" title="Changes to this notice">
        <p className="muted">
          This notice may be updated. The current version is shown on the login screen. Contact the gym owner
          for questions.
        </p>
      </PolicyCard>

      <SectionCard icon="shield" title="Your data deletion request">
        <p className="muted">
          Ask for your personal data to be deleted from Kaustav Fitness. This requests removal of your account
          details, member record, payments, check-ins, enquiries and fitness data.
        </p>

        {!user ? (
          <Alert tone="info">
            <div className="alert-body">
              Please sign in to request deletion of your personal data.{' '}
              <Link to="/login" className="text-link">
                Go to login
              </Link>
            </div>
          </Alert>
        ) : null}

        {alreadyRequested && requestedAt ? (
          <Alert tone="warn">
            <div className="alert-body">
              A deletion request was recorded for your account on {fmtDate(requestedAt.slice(0, 10))}.
              The gym owner will process it. You can keep using the app in the meantime.
            </div>
          </Alert>
        ) : null}

        {requested ? (
          <Alert tone="success">Your deletion request is recorded. The gym owner will process it.</Alert>
        ) : null}

        {canRequest ? (
          <button type="button" className="btn btn-danger" onClick={() => setConfirmOpen(true)}>
            <Icon name="alertCircle" size={16} />
            Request data deletion
          </button>
        ) : null}

        {mode === 'demo' ? (
          <p className="hint">Demo mode stores data only on this device. A request still deletes the demo records.</p>
        ) : null}

        {user && data.settings.gym_name ? (
          <p className="hint">Questions about data handling? Ask the gym owner ({data.settings.gym_name}).</p>
        ) : null}
      </SectionCard>
    </>
  )

  const standalone = (
    <div className="privacy-standalone">
      <header className="privacy-standalone-top">
        <div className="privacy-standalone-inner">
          <Link to="/" className="privacy-standalone-brand">
            <LogoMark size={30} />
            <span>Kaustav Fitness</span>
          </Link>
          <Link to="/login" className="btn btn-ghost btn-sm">
            Back to login
          </Link>
        </div>
      </header>
      <div className="page">{policy}</div>
    </div>
  )

  if (!inApp) {
    return standalone
  }

  return (
    <div className="page">
      <PageHead
        eyebrow="Privacy"
        title="Privacy notice"
        subtitle="What Kaustav Fitness stores, why, who can see it, and how to ask for deletion."
      />
      {policy}
      <ConfirmModal
        open={confirmOpen}
        title="Request data deletion"
        message="This records your deletion request. Your account details, member record, payments, check-ins, enquiries and fitness data will be removed. Financial records may be retained as required. Continue?"
        confirmLabel="Request deletion"
        busy={busy}
        onClose={() => setConfirmOpen(false)}
        onConfirm={() => void confirmRequest()}
      />
    </div>
  )
}
