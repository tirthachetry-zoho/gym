import { useEffect, useMemo, useState, type FormEvent } from 'react'
import { Link, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { useLanguage } from '../i18n'
import { LogoMark } from '../components/Brand'
import { Icon, type IconName } from '../components/Icon'
import { useToast } from '../components/Toast'
import { buildDemoData } from '../lib/seed'
import { dashboardStats } from '../lib/derive'
import { inr, validEmail } from '../lib/format'
import type { Role } from '../lib/types'

const FEATURES: { icon: IconName; title: string; text: string }[] = [
  { icon: 'phone', title: 'UPI QR + receipts', text: 'Amount filled in. Share on WhatsApp.' },
  { icon: 'chat', title: 'Auto reminders', text: 'Due, expiring and absent members.' },
  { icon: 'wifiOff', title: 'Works offline', text: 'View members and queue check-ins.' },
  { icon: 'shield', title: 'Private by design', text: 'Separate data for every gym.' },
]

const ROLE_ORDER: Role[] = ['owner', 'staff', 'member']

export default function LoginPage() {
  const { user, signIn, signUp, demoLogin, configured } = useAuth()
  const { t, lang, setLang } = useLanguage()
  const { toast } = useToast()
  const navigate = useNavigate()

  const [tab, setTab] = useState<'account' | 'demo'>('account')
  const [mode, setMode] = useState<'signin' | 'signup'>('signin')
  const [name, setName] = useState('')
  const [email, setEmail] = useState('')
  const [password, setPassword] = useState('')
  const [showPassword, setShowPassword] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [busy, setBusy] = useState(false)

  const stats = useMemo(() => {
    const demo = buildDemoData()
    return dashboardStats(demo)
  }, [])

  useEffect(() => {
    if (user) navigate('/app', { replace: true })
  }, [user, navigate])

  const switchMode = (next: 'signin' | 'signup') => {
    setMode(next)
    setError(null)
  }

  const switchTab = (next: 'account' | 'demo') => {
    setTab(next)
    setError(null)
  }

  const submit = async (event: FormEvent) => {
    event.preventDefault()
    setError(null)
    const cleanEmail = email.trim().toLowerCase()
    if (mode === 'signup' && name.trim().length < 2) {
      setError(t('Please enter your full name.'))
      return
    }
    if (!validEmail(cleanEmail)) {
      setError(t('Enter a valid email address.'))
      return
    }
    if (mode === 'signup' && password.length < 8) {
      setError(t('Password must be at least 8 characters.'))
      return
    }
    if (!password) {
      setError(t('Enter your password.'))
      return
    }
    setBusy(true)
    try {
      const result =
        mode === 'signup' ? await signUp(name.trim(), cleanEmail, password) : await signIn(cleanEmail, password)
      if (!result.ok) {
        setError(result.error ?? 'Something went wrong. Please try again.')
        return
      }
      toast(mode === 'signup' ? `Welcome to ${'Kaustav Fitness'}, ${name.trim().split(/\s+/)[0]}!` : 'Welcome back!')
      navigate('/app', { replace: true })
    } finally {
      setBusy(false)
    }
  }

  const enterDemo = async (role: Role) => {
    setBusy(true)
    try {
      await demoLogin(role)
      const label = role === 'owner' ? 'Owner' : role === 'staff' ? 'Staff' : 'Member'
      toast(`${label} demo loaded`)
      navigate('/app', { replace: true })
    } finally {
      setBusy(false)
    }
  }

  return (
    <div className="login-page">
      <section className="login-brand ledger-grid" aria-label="About Kaustav Fitness">
        <div className="login-brand-inner">
          <div className="login-brand-top">
            <div className="brand-row">
              <LogoMark size={40} />
              <div>
                <div className="brand-name">Kaustav Fitness</div>
                <div className="brand-tag">Udyam · Hisaab · Tarakki</div>
              </div>
            </div>

            <div className="feature-badge">
              <span className="feature-dot" aria-hidden="true" />
              {t('Made for Indian gyms')}
            </div>
          </div>

          <div className="login-photo-hero" aria-label="Kaustav Fitness gym">
            <img className="login-photo-hero-img" src="/images/gym-hero.jpg" alt="Modern gym training floor with equipment" loading="eager" />
            <div className="login-photo-hero-overlay">
              <span className="login-photo-kicker">Kaustav Fitness</span>
              <h1 className="login-h1">
                {t('One khata for')}
                <br />
                {t('your whole gym.')}
              </h1>
              <p className="login-lead login-lead-on-photo">
                {t(
                  'Fees, attendance, reminders, receipts and reports — in one simple app your front desk can run on any phone.',
                )}
              </p>
            </div>
          </div>

          <div className="login-photo-strip" aria-label="Gym photos">
            <figure className="login-photo-tile">
              <img src="/images/gym-weights.jpg" alt="Strength training with weights" loading="lazy" />
              <figcaption>Strength</figcaption>
            </figure>
            <figure className="login-photo-tile">
              <img src="/images/gym-training.jpg" alt="Personal training session" loading="lazy" />
              <figcaption>Training</figcaption>
            </figure>
            <figure className="login-photo-tile">
              <img src="/images/gym-cardio.jpg" alt="Cardio and gym floor" loading="lazy" />
              <figcaption>Cardio</figcaption>
            </figure>
          </div>

          <div className="feature-grid">
            {FEATURES.map((feature) => (
              <div className="feature-card" key={feature.title}>
                <span className="feature-icon">
                  <Icon name={feature.icon} size={17} />
                </span>
                <div className="feature-title">{t(feature.title)}</div>
                <div className="feature-text">{t(feature.text)}</div>
              </div>
            ))}
          </div>

          <div className="khata-card">
            <div className="khata-head">
              <span className="eyebrow">{t("Today's khata")}</span>
              <span className="khata-pill">
                <Icon name="checkCircle" size={13} />
                {stats.receiptsMonth} {t('fees collected')}
              </span>
            </div>
            <div className="khata-amount">{inr(stats.collectedMonth)}</div>
            <div className="khata-grid">
              <div className="khata-stat khata-checkin">
                <strong>{stats.checkinsToday}</strong>
                <span>{t('Check-ins')}</span>
              </div>
              <div className="khata-stat khata-dues">
                <strong>{stats.dues.length}</strong>
                <span>{t('Dues')}</span>
              </div>
              <div className="khata-stat khata-follow">
                <strong>{stats.followUps.length}</strong>
                <span>{t('Follow-ups')}</span>
              </div>
            </div>
          </div>
        </div>
      </section>

      <section className="login-right">
        <div className="login-right-inner">
          <div className="login-topbar">
            <span className="eyebrow">{t('Gym owner & staff login')}</span>
            <button
              type="button"
              className="lang-pill"
              onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}
              aria-label="Switch language"
            >
              <Icon name="languages" size={15} />
              {lang === 'en' ? 'English' : 'हिन्दी'}
            </button>
          </div>

          <div className="login-card">
            <div className="login-card-head">
              <span className="login-lock">
                <Icon name={mode === 'signup' ? 'userPlus' : 'lock'} size={21} />
              </span>
              <div>
                <h2 className="login-card-title">
                  {mode === 'signup' ? t('Create your gym account') : t('Welcome back')}
                </h2>
                <p className="login-card-sub">
                  {mode === 'signup'
                    ? t("Start your gym's khata. The first account becomes the owner.")
                    : t('Sign in to run your gym, collect fees and grow.')}
                </p>
              </div>
            </div>

            <div className="login-tabs" role="tablist" aria-label="Login options">
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'account'}
                className={`login-tab${tab === 'account' ? ' active' : ''}`}
                onClick={() => switchTab('account')}
              >
                {t('Sign in')}
              </button>
              <button
                type="button"
                role="tab"
                aria-selected={tab === 'demo'}
                className={`login-tab${tab === 'demo' ? ' active' : ''}`}
                onClick={() => switchTab('demo')}
              >
                {t('Demo access')}
              </button>
            </div>

            {tab === 'account' ? (
              <form className="login-form" onSubmit={submit} noValidate>
                {!configured ? (
                  <div className="alert alert-info">
                    <Icon name="info" size={17} />
                    <div className="alert-body">
                      {t(
                        "Online accounts aren't connected in this build. Use Demo access to explore the app, or connect the Amplify backend and deploy.",
                      )}
                    </div>
                  </div>
                ) : null}

                {error ? (
                  <div className="alert alert-error" role="alert">
                    <Icon name="alertCircle" size={17} />
                    <div className="alert-body">{error}</div>
                  </div>
                ) : null}

                {mode === 'signup' ? (
                  <div className="field">
                    <label className="label" htmlFor="login-name">
                      {t('Full name')}
                    </label>
                    <input
                      id="login-name"
                      className="input"
                      autoComplete="name"
                      value={name}
                      onChange={(e) => setName(e.target.value)}
                      placeholder="Kaustav Sharma"
                      disabled={!configured || busy}
                    />
                  </div>
                ) : null}

                <div className="field">
                  <label className="label" htmlFor="login-email">
                    {t('Email')}
                  </label>
                  <input
                    id="login-email"
                    className="input"
                    type="email"
                    inputMode="email"
                    autoComplete="email"
                    value={email}
                    onChange={(e) => setEmail(e.target.value)}
                    placeholder="you@gym.com"
                    disabled={!configured || busy}
                  />
                </div>

                <div className="field">
                  <label className="label" htmlFor="login-password">
                    {t('Password')}
                  </label>
                  <div className="input-wrap">
                    <input
                      id="login-password"
                      className="input input-with-btn"
                      type={showPassword ? 'text' : 'password'}
                      autoComplete={mode === 'signup' ? 'new-password' : 'current-password'}
                      value={password}
                      onChange={(e) => setPassword(e.target.value)}
                      placeholder={mode === 'signup' ? t('At least 8 characters') : '••••••••'}
                      disabled={!configured || busy}
                    />
                    <button
                      type="button"
                      className="input-btn"
                      onClick={() => setShowPassword((v) => !v)}
                      aria-label={showPassword ? 'Hide password' : 'Show password'}
                      tabIndex={-1}
                    >
                      <Icon name={showPassword ? 'eyeOff' : 'eye'} size={17} />
                    </button>
                  </div>
                </div>

                <button type="submit" className="btn btn-primary btn-lg btn-block" disabled={!configured || busy}>
                  {busy ? t('Please wait…') : mode === 'signup' ? t('Create account') : t('Sign in')}
                  {!busy ? <Icon name="arrowRight" size={16} /> : null}
                </button>

                <div className="login-switch">
                  {mode === 'signin' ? (
                    <button type="button" className="link-btn" onClick={() => switchMode('signup')}>
                      {t('New here? Create an account')}
                    </button>
                  ) : (
                    <button type="button" className="link-btn" onClick={() => switchMode('signin')}>
                      {t('Already have an account? Sign in')}
                    </button>
                  )}
                </div>
              </form>
            ) : (
              <div className="login-demo">
                <p className="login-demo-lead">
                  {t('Try each role instantly. Demo accounts are for testing only.')}
                </p>
                <div className="role-list">
                  {ROLE_ORDER.map((role) => {
                    const meta =
                      role === 'owner'
                        ? { tile: 'O', title: t('Owner demo'), desc: t('Reports, settings, everything') }
                        : role === 'staff'
                          ? {
                              tile: 'S',
                              title: t('Staff demo'),
                              desc: t('Front desk · members, check-ins, fee collection'),
                            }
                          : {
                              tile: 'M',
                              title: t('Member demo'),
                              desc: t('Member app · plan, payments, workouts, progress'),
                            }
                    return (
                      <button
                        key={role}
                        type="button"
                        className="role-btn"
                        onClick={() => void enterDemo(role)}
                        disabled={busy}
                      >
                        <span className={`role-tile role-tile-${role}`}>{meta.tile}</span>
                        <span className="role-text">
                          <span className="role-title">{meta.title}</span>
                          <span className="role-desc">{meta.desc}</span>
                        </span>
                        <Icon name="arrowRight" size={17} />
                      </button>
                    )
                  })}
                </div>
                <div className="test-note">
                  <strong>{t('Demo mode.')}</strong>{' '}
                  {t('Demo accounts work without the internet and never touch the live gym data.')}
                </div>
              </div>
            )}
          </div>

          <p className="login-foot">
            {t('By continuing you agree to the')} <Link to="/privacy">{t('privacy notice')}</Link>.{' '}
            {t(
              '. Kaustav Fitness stores contact and fitness data to run the gym and lets members request deletion of their personal data.',
            )}
          </p>
        </div>
      </section>
    </div>
  )
}
