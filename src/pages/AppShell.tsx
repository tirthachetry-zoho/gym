import { useEffect, useState } from 'react'
import { Link, NavLink, Outlet, useLocation, useNavigate } from 'react-router-dom'
import { useAuth } from '../auth/AuthContext'
import { useData } from '../data/DataContext'
import { useLanguage } from '../i18n'
import { LogoMark } from '../components/Brand'
import { Icon, type IconName } from '../components/Icon'
import { useToast } from '../components/Toast'
import { ROLE_LABELS } from '../lib/derive'
import type { Role } from '../lib/types'

interface NavItem {
  to: string
  label: string
  icon: IconName
  end?: boolean
}

const NAV: Record<Role, NavItem[]> = {
  owner: [
    { to: '/app', label: 'Dashboard', icon: 'dashboard', end: true },
    { to: '/app/members', label: 'Members', icon: 'users' },
    { to: '/app/payments', label: 'Payments', icon: 'wallet' },
    { to: '/app/checkins', label: 'Check-ins', icon: 'qr' },
    { to: '/app/enquiries', label: 'Enquiries', icon: 'clipboard' },
    { to: '/app/plans', label: 'Plans', icon: 'receipt' },
    { to: '/app/fitness', label: 'Fitness', icon: 'dumbbell' },
    { to: '/app/expenses', label: 'Expenses', icon: 'trend' },
    { to: '/app/reports', label: 'Reports', icon: 'chart' },
    { to: '/app/import-export', label: 'Import / Export', icon: 'upload' },
    { to: '/app/settings', label: 'Settings', icon: 'settings' },
    { to: '/app/more', label: 'More', icon: 'more' },
    { to: '/app/privacy', label: 'Privacy', icon: 'shield' },
  ],
  staff: [
    { to: '/app', label: 'Dashboard', icon: 'dashboard', end: true },
    { to: '/app/members', label: 'Members', icon: 'users' },
    { to: '/app/payments', label: 'Payments', icon: 'wallet' },
    { to: '/app/checkins', label: 'Check-ins', icon: 'qr' },
    { to: '/app/plans', label: 'Plans', icon: 'receipt' },
    { to: '/app/more', label: 'More', icon: 'more' },
    { to: '/app/privacy', label: 'Privacy', icon: 'shield' },
  ],
  member: [
    { to: '/app', label: 'My home', icon: 'home', end: true },
    { to: '/app/my-checkin', label: 'My check-in', icon: 'qr' },
    { to: '/app/payments', label: 'Payments', icon: 'wallet' },
    { to: '/app/fitness', label: 'Fitness', icon: 'dumbbell' },
    { to: '/app/more', label: 'More', icon: 'more' },
  ],
}

const WORKSPACE_LABEL: Record<Role, string> = {
  owner: 'Owner workspace',
  staff: 'Staff workspace',
  member: 'Member workspace',
}

export default function AppShell() {
  const { user, signOut } = useAuth()
  const { data, online, offline, usingCache, pendingCheckins, refresh, refreshing } = useData()
  const { t, lang, setLang } = useLanguage()
  const { toast } = useToast()
  const navigate = useNavigate()
  const location = useLocation()
  const [drawerOpen, setDrawerOpen] = useState(false)

  useEffect(() => {
    setDrawerOpen(false)
  }, [location.pathname])

  if (!user) return null

  const items = NAV[user.role]
  const roleLabel = t(ROLE_LABELS[user.role])
  const gymName = data.settings.gym_name || 'Kaustav Fitness'

  const handleSignOut = async () => {
    await signOut()
    toast('Signed out')
    navigate('/login', { replace: true })
  }

  return (
    <div className="shell">
      {drawerOpen ? (
        <div className="sidebar-backdrop" onClick={() => setDrawerOpen(false)} aria-hidden="true" />
      ) : null}

      <aside className={`sidebar${drawerOpen ? ' sidebar-open' : ''}`} aria-label="Main navigation">
        <div className="sidebar-inner">
          <Link to="/app" className="side-brand">
            <LogoMark size={38} />
            <span>
              <span className="side-brand-name">Kaustav Fitness</span>
              <span className="side-brand-tag">Udyam · Hisaab · Tarakki</span>
            </span>
          </Link>

          <div className="side-gym">
            <strong>{gymName}</strong>
            <span>
              {user.name} · {roleLabel}
            </span>
          </div>

          <nav className="side-nav">
            {items.map((item) => (
              <NavLink
                key={item.to}
                to={item.to}
                end={item.end}
                className={({ isActive }) => `side-link${isActive ? ' active' : ''}`}
              >
                <Icon name={item.icon} size={18} />
                <span>{t(item.label)}</span>
                {item.to === '/app/checkins' && pendingCheckins > 0 ? (
                  <span className="side-count" title="Check-ins waiting to sync">
                    {pendingCheckins}
                  </span>
                ) : null}
              </NavLink>
            ))}
          </nav>

          <div className="side-bottom">
            <div className="side-offline">
              <div className="side-offline-title">
                <Icon name="wifiOff" size={14} />
                {t('Offline ready')}
              </div>
              <p>
                {t('Members and queued check-ins stay on this device when the network drops.')}
              </p>
            </div>
            <div className="side-foot">
              <button type="button" className="side-lang" onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}>
                <Icon name="languages" size={14} />
                {lang === 'en' ? 'English' : 'हिन्दी'}
              </button>
              <button type="button" className="side-signout" onClick={() => void handleSignOut()} aria-label={t('Sign out')}>
                <Icon name="logout" size={16} />
              </button>
            </div>
          </div>
        </div>
      </aside>

      <div className="main">
        <header className="topbar">
          <div className="topbar-left">
            <button
              type="button"
              className="mobile-menu-btn"
              onClick={() => setDrawerOpen(true)}
              aria-label="Open menu"
            >
              <Icon name="menu" size={20} />
            </button>
            <div className="topbar-titles">
              <div className="topbar-title">{gymName}</div>
              <div className="topbar-sub">
                {user.name} · {t(WORKSPACE_LABEL[user.role])}
              </div>
            </div>
          </div>
          <div className="topbar-right">
            {user.demo ? <span className="badge badge-amber topbar-badge">Demo</span> : null}
            <button type="button" className="lang-pill" onClick={() => setLang(lang === 'en' ? 'hi' : 'en')}>
              <Icon name="languages" size={15} />
              <span className="lang-pill-label">{lang === 'en' ? 'English' : 'हिन्दी'}</span>
            </button>
            <button
              type="button"
              className="icon-btn topbar-signout"
              onClick={() => void handleSignOut()}
              aria-label={t('Sign out')}
              title={t('Sign out')}
            >
              <Icon name="logout" size={17} />
            </button>
          </div>
        </header>

        {offline ? (
          <div className="banner banner-warn" role="status">
            <Icon name="wifiOff" size={16} />
            <span>
              {usingCache || !online
                ? 'You are offline. Showing data saved on this device.'
                : 'Connection is weak. Showing saved data.'}
              {pendingCheckins > 0
                ? ` ${pendingCheckins} check-in${pendingCheckins === 1 ? '' : 's'} queued and will sync automatically.`
                : ''}
            </span>
            {online ? (
              <button type="button" className="banner-btn" onClick={() => void refresh()} disabled={refreshing}>
                {refreshing ? 'Refreshing…' : 'Refresh'}
              </button>
            ) : null}
          </div>
        ) : pendingCheckins > 0 ? (
          <div className="banner banner-info" role="status">
            <Icon name="refresh" size={16} />
            <span>
              {pendingCheckins} check-in{pendingCheckins === 1 ? '' : 's'} waiting to sync to the gym server.
            </span>
            <button type="button" className="banner-btn" onClick={() => void refresh()} disabled={refreshing}>
              {refreshing ? 'Syncing…' : 'Sync now'}
            </button>
          </div>
        ) : null}

        <main className="content">
          <Outlet />
        </main>
      </div>
    </div>
  )
}
