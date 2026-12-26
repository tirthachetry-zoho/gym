import type { ReactNode } from 'react'
import { BrowserRouter, Navigate, Route, Routes } from 'react-router-dom'
import { LanguageProvider } from './i18n'
import { ToastProvider } from './components/Toast'
import { AuthProvider, useAuth } from './auth/AuthContext'
import { DataProvider } from './data/DataContext'
import { LogoMark } from './components/Brand'
import { Spinner } from './components/ui'
import LoginPage from './pages/LoginPage'
import Privacy from './pages/Privacy'
import AppShell from './pages/AppShell'
import Dashboard from './pages/Dashboard'
import MemberHome from './pages/MemberHome'
import Members from './pages/Members'
import Payments from './pages/Payments'
import Checkins from './pages/Checkins'
import MemberCheckin from './pages/MemberCheckin'
import Enquiries from './pages/Enquiries'
import Plans from './pages/Plans'
import Fitness from './pages/Fitness'
import Expenses from './pages/Expenses'
import Reports from './pages/Reports'
import ImportExport from './pages/ImportExport'
import Settings from './pages/Settings'
import More from './pages/More'
import type { Role } from './lib/types'

function Splash() {
  return (
    <div className="splash">
      <LogoMark size={48} />
      <Spinner label="Loading Kaustav Fitness…" />
    </div>
  )
}

/** Index of the workspace: members get their own home, others the dashboard. */
function RoleIndex() {
  const { user } = useAuth()
  if (user?.role === 'member') return <MemberHome />
  return <Dashboard />
}

/** Route guard: only the listed roles may open this route. */
function RequireRoles({ roles, children }: { roles: Role[]; children: ReactNode }) {
  const { user } = useAuth()
  if (!user || !roles.includes(user.role)) {
    return <Navigate to="/" replace />
  }
  return <>{children}</>
}

function AppRoutes() {
  const { ready, user } = useAuth()
  if (!ready) return <Splash />
  return (
    <Routes>
      <Route path="/login" element={user ? <Navigate to="/app" replace /> : <LoginPage />} />
      <Route path="/privacy" element={<Privacy />} />
      <Route
        path="/app"
        element={user ? <AppShell /> : <Navigate to="/login" replace />}
      >
        <Route index element={<RoleIndex />} />
        <Route
          path="members"
          element={
            <RequireRoles roles={['owner', 'staff']}>
              <Members />
            </RequireRoles>
          }
        />
        <Route
          path="payments"
          element={
            <RequireRoles roles={['owner', 'staff', 'member']}>
              <Payments />
            </RequireRoles>
          }
        />
        <Route
          path="checkins"
          element={
            <RequireRoles roles={['owner', 'staff']}>
              <Checkins />
            </RequireRoles>
          }
        />
        <Route
          path="my-checkin"
          element={
            <RequireRoles roles={['member']}>
              <MemberCheckin />
            </RequireRoles>
          }
        />
        <Route
          path="enquiries"
          element={
            <RequireRoles roles={['owner']}>
              <Enquiries />
            </RequireRoles>
          }
        />
        <Route
          path="plans"
          element={
            <RequireRoles roles={['owner', 'staff']}>
              <Plans />
            </RequireRoles>
          }
        />
        <Route
          path="fitness"
          element={
            <RequireRoles roles={['owner', 'staff', 'member']}>
              <Fitness />
            </RequireRoles>
          }
        />
        <Route
          path="expenses"
          element={
            <RequireRoles roles={['owner']}>
              <Expenses />
            </RequireRoles>
          }
        />
        <Route
          path="reports"
          element={
            <RequireRoles roles={['owner']}>
              <Reports />
            </RequireRoles>
          }
        />
        <Route
          path="import-export"
          element={
            <RequireRoles roles={['owner']}>
              <ImportExport />
            </RequireRoles>
          }
        />
        <Route
          path="settings"
          element={
            <RequireRoles roles={['owner']}>
              <Settings />
            </RequireRoles>
          }
        />
        <Route
          path="more"
          element={
            <RequireRoles roles={['owner', 'staff', 'member']}>
              <More />
            </RequireRoles>
          }
        />
        <Route
          path="privacy"
          element={
            <RequireRoles roles={['owner', 'staff']}>
              <Privacy />
            </RequireRoles>
          }
        />
      </Route>
      <Route
        path="*"
        element={user ? <Navigate to="/app" replace /> : <Navigate to="/login" replace />}
      />
    </Routes>
  )
}

export default function App() {
  return (
    <LanguageProvider>
      <ToastProvider>
        <AuthProvider>
          <DataProvider>
            <BrowserRouter>
              <AppRoutes />
            </BrowserRouter>
          </DataProvider>
        </AuthProvider>
      </ToastProvider>
    </LanguageProvider>
  )
}
