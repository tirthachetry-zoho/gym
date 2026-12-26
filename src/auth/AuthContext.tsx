import { createContext, useCallback, useContext, useEffect, useMemo, useState, type ReactNode } from 'react'
import { backendConfigured, getBackend } from '../lib/backend'
import {
  DEMO_MEMBER_EMAIL,
  DEMO_MEMBER_ID,
  DEMO_OWNER_EMAIL,
  DEMO_OWNER_ID,
  DEMO_STAFF_EMAIL,
  DEMO_STAFF_ID,
} from '../lib/seed'
import { DemoStore } from '../lib/store/demoStore'
import type { Profile, Role, SessionUser } from '../lib/types'

export type AuthMode = 'remote' | 'demo' | 'anonymous'

export interface AuthResult {
  ok: boolean
  error?: string
}

interface AuthContextValue {
  ready: boolean
  mode: AuthMode
  user: SessionUser | null
  configured: boolean
  signIn: (email: string, password: string) => Promise<AuthResult>
  signUp: (name: string, email: string, password: string) => Promise<AuthResult>
  demoLogin: (role: Role) => Promise<void>
  signOut: () => Promise<void>
  refreshUser: () => Promise<void>
  requestDeletion: () => Promise<AuthResult>
}

const SESSION_KEY = 'kf.demo.session'

const DEMO_USERS: Record<Role, SessionUser> = {
  owner: {
    id: DEMO_OWNER_ID,
    name: 'Kaustav',
    email: DEMO_OWNER_EMAIL,
    role: 'owner',
    memberId: null,
    demo: true,
  },
  staff: {
    id: DEMO_STAFF_ID,
    name: 'Ankita Saikia',
    email: DEMO_STAFF_EMAIL,
    role: 'staff',
    memberId: null,
    demo: true,
  },
  // The demo seed always creates Rituraj Gogoi first, so his member id is 1.
  member: {
    id: DEMO_MEMBER_ID,
    name: 'Rituraj Gogoi',
    email: DEMO_MEMBER_EMAIL,
    role: 'member',
    memberId: 1,
    demo: true,
  },
}

const AuthContext = createContext<AuthContextValue | null>(null)

interface AuthApiError {
  code?: string
  message?: string
  status?: number
}

function authErrorMessage(error: unknown): string {
  const e = (error ?? {}) as AuthApiError
  const code = e.code || ''
  const message = e.message || ''
  const status = typeof e.status === 'number' ? e.status : 0
  if (status === 0 || /failed to fetch|network|fetch failed|load failed|aborted|timeout/i.test(message)) {
    return "Can't reach the gym server. Check your connection and try again."
  }
  switch (code) {
    case 'INVALID_EMAIL_OR_PASSWORD':
      return 'Incorrect email or password.'
    case 'USER_ALREADY_EXISTS_USE_ANOTHER_EMAIL':
      return 'An account with this email already exists. Sign in instead.'
    case 'PASSWORD_TOO_SHORT':
      return 'Password must be at least 8 characters.'
    case 'PASSWORD_TOO_LONG':
      return 'That password is too long.'
    case 'INVALID_EMAIL':
      return 'Enter a valid email address.'
    case 'EMAIL_PASSWORD_SIGN_UP_DISABLED':
      return 'New sign-ups are turned off for this gym.'
    case 'INVALID_ORIGIN':
      return "This site isn't allowed to sign in to the gym server yet. Please try again shortly."
    case 'INVALID_CALLBACK_URL':
      return 'Sign-up needs a trusted site address. Please try again shortly.'
    case 'DATABASE_UNAVAILABLE':
    case 'DATABASE_CONNECTION_LIMIT':
      return 'The gym server is waking up. Please try again in a moment.'
    default:
      return message || 'Something went wrong. Please try again.'
  }
}

function toSessionUser(profile: Profile, fallbackName: string, fallbackEmail: string): SessionUser {
  return {
    id: profile.user_id,
    name: profile.full_name || fallbackName || fallbackEmail.split('@')[0] || 'Member',
    email: profile.email || fallbackEmail,
    role: profile.role,
    memberId: profile.member_id,
    deletionRequestedAt: profile.deletion_requested_at,
  }
}

function demoSessionUser(role: Role): SessionUser {
  const base = DEMO_USERS[role]
  if (role !== 'member') return { ...base }
  const profile = DemoStore.getDemoProfile(base.id)
  const memberId = profile?.member_id ?? base.memberId
  return { ...base, memberId, deletionRequestedAt: profile?.deletion_requested_at ?? null }
}

async function selectProfile(userId: string): Promise<Profile | null> {
  const { data, error } = await getBackend().from('profiles').select('*').eq('user_id', userId).maybeSingle()
  if (error) throw error
  return (data as Profile | null) ?? null
}

/** Fetch the signed-in user's profile, creating a member profile on first sign-in. */
async function fetchOrCreateProfile(
  userId: string,
  email: string,
  name: string,
  allowCreate: boolean,
): Promise<Profile | null> {
  let profile = await selectProfile(userId)
  if (profile || !allowCreate) return profile

  const cleanName = (name || email.split('@')[0] || 'Member').trim().slice(0, 80)
  const backend = getBackend()
  const inserted = await backend
    .from('profiles')
    .insert({ user_id: userId, full_name: cleanName, email: email || null })
    .select()
  if (inserted.error) {
    // A concurrent attempt may have created it; check again before failing.
    profile = await selectProfile(userId)
    if (!profile) throw inserted.error
    return profile
  }
  profile = (inserted.data?.[0] as Profile | undefined) ?? (await selectProfile(userId))
  return profile
}

export function AuthProvider({ children }: { children: ReactNode }) {
  const [ready, setReady] = useState(false)
  const [mode, setMode] = useState<AuthMode>('anonymous')
  const [user, setUser] = useState<SessionUser | null>(null)

  useEffect(() => {
    let cancelled = false

    async function init() {
      // 1. Demo session (works offline, never calls the backend).
      try {
        const storedRole = localStorage.getItem(SESSION_KEY) as Role | null
        if (storedRole && storedRole in DEMO_USERS) {
          if (!cancelled) {
            setMode('demo')
            setUser(demoSessionUser(storedRole))
            setReady(true)
          }
          return
        }
      } catch {
        // ignore storage errors
      }

      // 2. Online account session.
      if (backendConfigured) {
        try {
          const backend = getBackend()
          const { data } = await backend.auth.getSession()
          const sessionUser = data?.session?.user
          if (sessionUser?.id) {
            const profile = await fetchOrCreateProfile(
              String(sessionUser.id),
              sessionUser.email ?? '',
              sessionUser.name ?? '',
              false,
            )
            if (profile && !cancelled) {
              setMode('remote')
              setUser(toSessionUser(profile, sessionUser.name ?? '', sessionUser.email ?? ''))
            }
          }
        } catch (error) {
          console.warn('Session restore failed:', error)
        }
      }

      if (!cancelled) setReady(true)
    }

    void init()
    return () => {
      cancelled = true
    }
  }, [])

  const signIn = useCallback(async (email: string, password: string): Promise<AuthResult> => {
    if (!backendConfigured) {
      return { ok: false, error: 'Online accounts are not connected in this build. Use Demo access to explore.' }
    }
    const cleanEmail = email.trim().toLowerCase()
    try {
      const backend = getBackend()
      const { data, error } = await backend.auth.signIn.email({ email: cleanEmail, password })
      if (error) return { ok: false, error: authErrorMessage(error) }
      const authUser = data?.session?.user ?? data?.user
      if (!authUser?.id) return { ok: false, error: 'Sign in failed. Please check your email and password.' }
      const profile = await fetchOrCreateProfile(
        String(authUser.id),
        authUser.email ?? cleanEmail,
        authUser.name ?? '',
        true,
      )
      if (!profile) return { ok: false, error: "We couldn't load your profile. Please try again." }
      setMode('remote')
      setUser(toSessionUser(profile, authUser.name ?? '', authUser.email ?? cleanEmail))
      return { ok: true }
    } catch (error) {
      return { ok: false, error: authErrorMessage(error) }
    }
  }, [])

  const signUp = useCallback(async (name: string, email: string, password: string): Promise<AuthResult> => {
    if (!backendConfigured) {
      return { ok: false, error: 'Online accounts are not connected in this build. Use Demo access to explore.' }
    }
    const cleanName = name.trim()
    const cleanEmail = email.trim().toLowerCase()
    try {
      const backend = getBackend()
      const { data, error } = await backend.auth.signUp.email({ email: cleanEmail, password, name: cleanName })
      if (error) return { ok: false, error: authErrorMessage(error) }
      const authUser = data?.user ?? data?.session?.user
      if (!authUser?.id) {
        // Email verification is on: the account exists but needs confirmation.
        return { ok: true, error: undefined }
      }
      let profile = await fetchOrCreateProfile(String(authUser.id), authUser.email ?? cleanEmail, cleanName, true)
      if (!profile) return { ok: false, error: "Your account was created, but the profile couldn't be loaded. Please sign in." }

      // First account on a fresh gym becomes its owner.
      const claim = await backend.rpc('claim_owner')
      if (claim.error) console.warn('claim_owner failed:', claim.error)
      if (claim.data === true) {
        profile = (await selectProfile(String(authUser.id))) ?? profile
      }

      setMode('remote')
      setUser(toSessionUser(profile, cleanName, cleanEmail))
      return { ok: true }
    } catch (error) {
      return { ok: false, error: authErrorMessage(error) }
    }
  }, [])

  const demoLogin = useCallback(async (role: Role) => {
    // Seeding/loading the demo store here makes sure the local branch exists
    // before the first screen reads it.
    new DemoStore()
    try {
      localStorage.setItem(SESSION_KEY, role)
    } catch {
      // ignore storage errors
    }
    setMode('demo')
    setUser(demoSessionUser(role))
  }, [])

  const clearRemoteCache = (userId: string) => {
    try {
      localStorage.removeItem(`kf.cache.v1.${userId}`)
      localStorage.removeItem(`kf.queue.v1.${userId}`)
    } catch {
      // ignore
    }
  }

  const signOut = useCallback(async () => {
    const current = user
    try {
      localStorage.removeItem(SESSION_KEY)
    } catch {
      // ignore
    }
    if (mode === 'remote' && backendConfigured) {
      try {
        await getBackend().auth.signOut()
      } catch (error) {
        console.warn('Sign out request failed:', error)
      }
    }
    if (current && !current.demo) clearRemoteCache(current.id)
    setUser(null)
    setMode('anonymous')
  }, [mode, user])

  const refreshUser = useCallback(async () => {
    if (!user) return
    if (mode === 'demo') {
      setUser(demoSessionUser(user.role))
      return
    }
    if (!backendConfigured) return
    try {
      const backend = getBackend()
      const { data } = await backend.auth.getSession()
      const sessionUser = data?.session?.user
      if (!sessionUser?.id) {
        setUser(null)
        setMode('anonymous')
        return
      }
      const profile = await fetchOrCreateProfile(
        String(sessionUser.id),
        sessionUser.email ?? '',
        sessionUser.name ?? '',
        true,
      )
      if (profile) setUser(toSessionUser(profile, sessionUser.name ?? '', sessionUser.email ?? ''))
    } catch (error) {
      console.warn('Could not refresh the account:', error)
    }
  }, [mode, user])

  const requestDeletion = useCallback(async (): Promise<AuthResult> => {
    if (!user) return { ok: false, error: 'Please sign in first.' }
    if (mode === 'demo') {
      DemoStore.markDeletion(user.id)
      setUser(demoSessionUser(user.role))
      return { ok: true }
    }
    try {
      const { error } = await getBackend().rpc('request_account_deletion')
      if (error) return { ok: false, error: authErrorMessage(error) }
      await refreshUser()
      return { ok: true }
    } catch (error) {
      return { ok: false, error: authErrorMessage(error) }
    }
  }, [mode, refreshUser, user])

  const value = useMemo<AuthContextValue>(
    () => ({
      ready,
      mode,
      user,
      configured: backendConfigured,
      signIn,
      signUp,
      demoLogin,
      signOut,
      refreshUser,
      requestDeletion,
    }),
    [ready, mode, user, signIn, signUp, demoLogin, signOut, refreshUser, requestDeletion],
  )

  return <AuthContext.Provider value={value}>{children}</AuthContext.Provider>
}

export function useAuth(): AuthContextValue {
  const ctx = useContext(AuthContext)
  if (!ctx) throw new Error('useAuth must be used inside AuthProvider')
  return ctx
}
