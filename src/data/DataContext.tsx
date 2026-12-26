import {
  createContext,
  useCallback,
  useContext,
  useEffect,
  useMemo,
  useRef,
  useState,
  type ReactNode,
} from 'react'
import { useAuth } from '../auth/AuthContext'
import { useOnlineStatus } from '../hooks/useOnlineStatus'
import { receiptNoFor } from '../lib/format'
import { DemoStore } from '../lib/store/demoStore'
import { RemoteStore } from '../lib/store/remoteStore'
import { errorMessage, isOfflineError, StoreError, type PaymentResult, type Store } from '../lib/store/store'
import {
  DEFAULT_SETTINGS,
  type AppData,
  type Assignment,
  type AssignmentInput,
  type Checkin,
  type CheckinInput,
  type CheckinSource,
  type Enquiry,
  type EnquiryInput,
  type Expense,
  type ExpenseInput,
  type GymSettings,
  type Member,
  type MemberInput,
  type PaymentInput,
  type Plan,
  type PlanInput,
  type Profile,
  type ProgressInput,
  type ProgressLog,
} from '../lib/types'

export const EMPTY_DATA: AppData = {
  settings: { ...DEFAULT_SETTINGS },
  plans: [],
  members: [],
  payments: [],
  checkins: [],
  enquiries: [],
  expenses: [],
  assignments: [],
  progress: [],
  profiles: [],
}

interface PendingCheckin {
  member_id: number
  checked_in_at: string
  source: CheckinSource
}

interface DataContextValue {
  data: AppData
  loading: boolean
  refreshing: boolean
  error: string | null
  offline: boolean
  usingCache: boolean
  online: boolean
  pendingCheckins: number
  refresh: () => Promise<void>
  resetDemo: () => void
  addMember: (input: MemberInput) => Promise<Member>
  updateMember: (id: number, patch: Partial<MemberInput>) => Promise<Member>
  deleteMember: (id: number) => Promise<void>
  collectPayment: (input: PaymentInput) => Promise<PaymentResult>
  deletePayment: (id: number) => Promise<void>
  addCheckin: (input: CheckinInput) => Promise<Checkin>
  deleteCheckin: (id: number) => Promise<void>
  addEnquiry: (input: EnquiryInput) => Promise<Enquiry>
  updateEnquiry: (
    id: number,
    patch: Partial<Pick<Enquiry, 'status' | 'follow_up_on' | 'message' | 'interest'>>,
  ) => Promise<Enquiry>
  deleteEnquiry: (id: number) => Promise<void>
  savePlan: (input: PlanInput, id?: number) => Promise<Plan>
  deletePlan: (id: number) => Promise<void>
  addExpense: (input: ExpenseInput) => Promise<Expense>
  deleteExpense: (id: number) => Promise<void>
  saveAssignment: (input: AssignmentInput, id?: number) => Promise<Assignment>
  deleteAssignment: (id: number) => Promise<void>
  saveProgress: (input: ProgressInput, id?: number) => Promise<ProgressLog>
  deleteProgress: (id: number) => Promise<void>
  updateSettings: (patch: Partial<GymSettings>) => Promise<GymSettings>
  updateProfile: (
    userId: string,
    patch: { role?: Profile['role']; member_id?: number | null; deletion_requested_at?: string | null; full_name?: string },
  ) => Promise<Profile>
}

const DataContext = createContext<DataContextValue | null>(null)

function readJSON<T>(key: string, fallback: T): T {
  try {
    const raw = localStorage.getItem(key)
    if (!raw) return fallback
    return JSON.parse(raw) as T
  } catch {
    return fallback
  }
}

function writeJSON(key: string, value: unknown): void {
  try {
    localStorage.setItem(key, JSON.stringify(value))
  } catch {
    // Storage full or unavailable: the app still works for this session.
  }
}

function withPending(data: AppData, queue: PendingCheckin[]): AppData {
  if (queue.length === 0) return data
  const pending: Checkin[] = queue.map((item, index) => ({
    id: -(index + 1),
    member_id: item.member_id,
    checked_in_at: item.checked_in_at,
    source: item.source,
    pending: true,
  }))
  return { ...data, checkins: [...pending, ...data.checkins] }
}

function stripPending(data: AppData): AppData {
  if (!data.checkins.some((c) => c.pending)) return data
  return { ...data, checkins: data.checkins.filter((c) => !c.pending) }
}

function sortProgress(list: ProgressLog[]): ProgressLog[] {
  return [...list].sort((a, b) => b.logged_on.localeCompare(a.logged_on) || b.id - a.id)
}

function sortPlans(list: Plan[]): Plan[] {
  return [...list].sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
}

export function DataProvider({ children }: { children: ReactNode }) {
  const { user, mode: authMode } = useAuth()
  const online = useOnlineStatus()
  const [data, setData] = useState<AppData>(EMPTY_DATA)
  const [loading, setLoading] = useState(true)
  const [refreshing, setRefreshing] = useState(false)
  const [error, setError] = useState<string | null>(null)
  const [usingCache, setUsingCache] = useState(false)
  const [offlineFlag, setOfflineFlag] = useState(false)
  const [hasData, setHasData] = useState(false)
  const [queue, setQueue] = useState<PendingCheckin[]>([])

  const storeRef = useRef<Store | null>(null)
  const dataRef = useRef(data)
  dataRef.current = data
  const flushingRef = useRef(false)
  const wasOnlineRef = useRef(online)

  const userId = user?.id ?? ''
  const userRole = user?.role ?? 'member'
  const cacheKey = userId ? `kf.cache.v1.${userId}` : ''
  const queueKey = userId ? `kf.queue.v1.${userId}` : ''

  const readQueue = useCallback((): PendingCheckin[] => {
    if (!queueKey) return []
    return readJSON<PendingCheckin[]>(queueKey, [])
  }, [queueKey])

  const setQueueBoth = useCallback(
    (next: PendingCheckin[]) => {
      if (queueKey) writeJSON(queueKey, next)
      setQueue(next)
    },
    [queueKey],
  )

  const runLoad = useCallback(
    async (silent: boolean) => {
      const store = storeRef.current
      if (!store || !userId) return
      if (silent) setRefreshing(true)
      try {
        const fresh = await store.load()
        const pending = store.mode === 'remote' ? readQueue() : []
        setData(withPending(fresh, pending))
        setHasData(true)
        setError(null)
        setUsingCache(false)
        setOfflineFlag(false)
        if (store.mode === 'remote' && cacheKey) writeJSON(cacheKey, stripPending(fresh))
      } catch (e) {
        if (store.mode === 'remote' && cacheKey) {
          const cached = readJSON<AppData | null>(cacheKey, null)
          if (cached && Array.isArray(cached.members)) {
            setData(withPending(cached, readQueue()))
            setHasData(true)
            setUsingCache(true)
            setOfflineFlag(isOfflineError(e) || !navigator.onLine)
            setError(null)
            return
          }
        }
        setError(errorMessage(e))
      } finally {
        setLoading(false)
        setRefreshing(false)
      }
    },
    [userId, cacheKey, readQueue],
  )

  // New session or user: build the right store and load its data.
  useEffect(() => {
    if (!user) {
      storeRef.current = null
      setData(EMPTY_DATA)
      setHasData(false)
      setLoading(false)
      setError(null)
      setUsingCache(false)
      setQueue([])
      return
    }
    const store: Store = authMode === 'demo' ? new DemoStore() : new RemoteStore({ role: user.role })
    storeRef.current = store
    setLoading(true)
    setError(null)
    setUsingCache(false)
    setOfflineFlag(false)
    setHasData(false)
    setQueue(store.mode === 'remote' ? readJSON<PendingCheckin[]>(queueKey, []) : [])
    void runLoad(false)
    // Only identity and role matter here; profile refreshes must not reload the gym.
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [userId, userRole, authMode])

  // Keep the offline snapshot current after every successful change.
  useEffect(() => {
    if (!userId || authMode !== 'remote' || loading || !hasData || !cacheKey) return
    writeJSON(cacheKey, stripPending(data))
  }, [data, userId, authMode, loading, hasData, cacheKey])

  const flushQueue = useCallback(async (): Promise<void> => {
    const store = storeRef.current
    if (!store || store.mode !== 'remote' || flushingRef.current) return
    let pending = readQueue()
    if (pending.length === 0) return
    flushingRef.current = true
    try {
      while (pending.length > 0) {
        const item = pending[0]
        try {
          const saved = await store.addCheckin(item)
          pending = pending.slice(1)
          setQueueBoth(pending)
          setData((prev) => ({
            ...prev,
            checkins: [
              saved,
              ...prev.checkins.filter(
                (c) => !(c.pending && c.member_id === item.member_id && c.checked_in_at === item.checked_in_at),
              ),
            ],
          }))
        } catch (e) {
          if (isOfflineError(e)) break
          // The server refused this entry (for example, permissions changed):
          // drop it so it does not block the rest of the queue.
          pending = pending.slice(1)
          setQueueBoth(pending)
          setData((prev) => ({
            ...prev,
            checkins: prev.checkins.filter(
              (c) => !(c.pending && c.member_id === item.member_id && c.checked_in_at === item.checked_in_at),
            ),
          }))
        }
      }
    } finally {
      flushingRef.current = false
    }
  }, [queueKey, readQueue, setQueueBoth])

  const refresh = useCallback(async () => {
    await flushQueue()
    await runLoad(true)
  }, [flushQueue, runLoad])

  // Back online: sync queued check-ins, then refresh the snapshot.
  useEffect(() => {
    if (online && !wasOnlineRef.current && authMode === 'remote' && userId) {
      void refresh()
    }
    wasOnlineRef.current = online
  }, [online, authMode, userId, refresh])

  const ensureStore = useCallback((): Store => {
    const store = storeRef.current
    if (!store) throw new StoreError('Please sign in again.')
    return store
  }, [])

  const addMember = useCallback(async (input: MemberInput): Promise<Member> => {
    const member = await ensureStore().addMember(input)
    setData((prev) => ({ ...prev, members: [...prev.members, member].sort((a, b) => a.full_name.localeCompare(b.full_name)) }))
    return member
  }, [ensureStore])

  const updateMember = useCallback(async (id: number, patch: Partial<MemberInput>): Promise<Member> => {
    const member = await ensureStore().updateMember(id, patch)
    setData((prev) => ({
      ...prev,
      members: prev.members.map((m) => (m.id === id ? member : m)),
    }))
    return member
  }, [ensureStore])

  const deleteMember = useCallback(async (id: number): Promise<void> => {
    await ensureStore().deleteMember(id)
    setData((prev) => ({
      ...prev,
      members: prev.members.filter((m) => m.id !== id),
      payments: prev.payments.filter((p) => p.member_id !== id),
      checkins: prev.checkins.filter((c) => c.member_id !== id),
      assignments: prev.assignments.filter((a) => a.member_id !== id),
      progress: prev.progress.filter((p) => p.member_id !== id),
      profiles: prev.profiles.map((p) => (p.member_id === id ? { ...p, member_id: null } : p)),
    }))
  }, [ensureStore])

  const collectPayment = useCallback(async (input: PaymentInput): Promise<PaymentResult> => {
    const receipt = input.receipt_no ?? receiptNoFor(dataRef.current.payments, input.paid_on)
    const result = await ensureStore().collectPayment({ ...input, receipt_no: receipt })
    setData((prev) => ({
      ...prev,
      payments: [result.payment, ...prev.payments.filter((p) => p.id !== result.payment.id)],
      members: result.member ? prev.members.map((m) => (m.id === result.member!.id ? result.member! : m)) : prev.members,
    }))
    return result
  }, [ensureStore])

  const deletePayment = useCallback(async (id: number): Promise<void> => {
    await ensureStore().deletePayment(id)
    setData((prev) => ({ ...prev, payments: prev.payments.filter((p) => p.id !== id) }))
  }, [ensureStore])

  const queueCheckin = useCallback(
    (item: PendingCheckin): Checkin => {
      const next = [...readQueue(), item]
      setQueueBoth(next)
      const synthetic: Checkin = {
        id: -Date.now(),
        member_id: item.member_id,
        checked_in_at: item.checked_in_at,
        source: item.source,
        pending: true,
      }
      setData((prev) => ({ ...prev, checkins: [synthetic, ...prev.checkins] }))
      return synthetic
    },
    [readQueue, setQueueBoth],
  )

  const addCheckin = useCallback(
    async (input: CheckinInput): Promise<Checkin> => {
      const store = ensureStore()
      const item: PendingCheckin = {
        member_id: input.member_id,
        checked_in_at: input.checked_in_at ?? new Date().toISOString(),
        source: input.source,
      }
      if (store.mode === 'remote' && !navigator.onLine) return queueCheckin(item)
      try {
        const saved = await store.addCheckin(item)
        setData((prev) => ({ ...prev, checkins: [saved, ...prev.checkins] }))
        return saved
      } catch (e) {
        if (store.mode === 'remote' && isOfflineError(e)) return queueCheckin(item)
        throw e
      }
    },
    [ensureStore, queueCheckin],
  )

  const deleteCheckin = useCallback(async (id: number): Promise<void> => {
    await ensureStore().deleteCheckin(id)
    setData((prev) => ({ ...prev, checkins: prev.checkins.filter((c) => c.id !== id) }))
  }, [ensureStore])

  const addEnquiry = useCallback(async (input: EnquiryInput): Promise<Enquiry> => {
    const enquiry = await ensureStore().addEnquiry(input)
    setData((prev) => ({ ...prev, enquiries: [enquiry, ...prev.enquiries] }))
    return enquiry
  }, [ensureStore])

  const updateEnquiry = useCallback(
    async (
      id: number,
      patch: Partial<Pick<Enquiry, 'status' | 'follow_up_on' | 'message' | 'interest'>>,
    ): Promise<Enquiry> => {
      const enquiry = await ensureStore().updateEnquiry(id, patch)
      setData((prev) => ({ ...prev, enquiries: prev.enquiries.map((e) => (e.id === id ? enquiry : e)) }))
      return enquiry
    },
    [ensureStore],
  )

  const deleteEnquiry = useCallback(async (id: number): Promise<void> => {
    await ensureStore().deleteEnquiry(id)
    setData((prev) => ({ ...prev, enquiries: prev.enquiries.filter((e) => e.id !== id) }))
  }, [ensureStore])

  const savePlan = useCallback(async (input: PlanInput, id?: number): Promise<Plan> => {
    const plan = await ensureStore().savePlan(input, id)
    setData((prev) => ({
      ...prev,
      plans: sortPlans(id ? prev.plans.map((p) => (p.id === id ? plan : p)) : [...prev.plans, plan]),
    }))
    return plan
  }, [ensureStore])

  const deletePlan = useCallback(async (id: number): Promise<void> => {
    await ensureStore().deletePlan(id)
    setData((prev) => ({
      ...prev,
      plans: prev.plans.filter((p) => p.id !== id),
      members: prev.members.map((m) => (m.plan_id === id ? { ...m, plan_id: null } : m)),
    }))
  }, [ensureStore])

  const addExpense = useCallback(async (input: ExpenseInput): Promise<Expense> => {
    const expense = await ensureStore().addExpense(input)
    setData((prev) => ({ ...prev, expenses: [expense, ...prev.expenses] }))
    return expense
  }, [ensureStore])

  const deleteExpense = useCallback(async (id: number): Promise<void> => {
    await ensureStore().deleteExpense(id)
    setData((prev) => ({ ...prev, expenses: prev.expenses.filter((e) => e.id !== id) }))
  }, [ensureStore])

  const saveAssignment = useCallback(async (input: AssignmentInput, id?: number): Promise<Assignment> => {
    const assignment = await ensureStore().saveAssignment(input, id)
    setData((prev) => ({
      ...prev,
      assignments: id
        ? prev.assignments.map((a) => (a.id === id ? assignment : a))
        : [...prev.assignments, assignment],
    }))
    return assignment
  }, [ensureStore])

  const deleteAssignment = useCallback(async (id: number): Promise<void> => {
    await ensureStore().deleteAssignment(id)
    setData((prev) => ({ ...prev, assignments: prev.assignments.filter((a) => a.id !== id) }))
  }, [ensureStore])

  const saveProgress = useCallback(async (input: ProgressInput, id?: number): Promise<ProgressLog> => {
    const log = await ensureStore().saveProgress(input, id)
    setData((prev) => ({
      ...prev,
      progress: sortProgress(id ? prev.progress.map((p) => (p.id === id ? log : p)) : [log, ...prev.progress]),
    }))
    return log
  }, [ensureStore])

  const deleteProgress = useCallback(async (id: number): Promise<void> => {
    await ensureStore().deleteProgress(id)
    setData((prev) => ({ ...prev, progress: prev.progress.filter((p) => p.id !== id) }))
  }, [ensureStore])

  const updateSettings = useCallback(async (patch: Partial<GymSettings>): Promise<GymSettings> => {
    const settings = await ensureStore().updateSettings(patch)
    setData((prev) => ({ ...prev, settings }))
    return settings
  }, [ensureStore])

  const updateProfile = useCallback(
    async (
      targetId: string,
      patch: { role?: Profile['role']; member_id?: number | null; deletion_requested_at?: string | null; full_name?: string },
    ): Promise<Profile> => {
      const profile = await ensureStore().updateProfile(targetId, patch)
      setData((prev) => ({ ...prev, profiles: prev.profiles.map((p) => (p.user_id === targetId ? profile : p)) }))
      return profile
    },
    [ensureStore],
  )

  const resetDemo = useCallback(() => {
    const store = storeRef.current
    if (store instanceof DemoStore) {
      const fresh = store.reset()
      setData(fresh)
      setHasData(true)
    }
  }, [])

  const pendingCheckins = queue.length
  const offline = !online || offlineFlag || usingCache

  const value = useMemo<DataContextValue>(
    () => ({
      data,
      loading,
      refreshing,
      error,
      offline,
      usingCache,
      online,
      pendingCheckins,
      refresh,
      resetDemo,
      addMember,
      updateMember,
      deleteMember,
      collectPayment,
      deletePayment,
      addCheckin,
      deleteCheckin,
      addEnquiry,
      updateEnquiry,
      deleteEnquiry,
      savePlan,
      deletePlan,
      addExpense,
      deleteExpense,
      saveAssignment,
      deleteAssignment,
      saveProgress,
      deleteProgress,
      updateSettings,
      updateProfile,
    }),
    [
      data, loading, refreshing, error, offline, usingCache, online, pendingCheckins, refresh, resetDemo,
      addMember, updateMember, deleteMember, collectPayment, deletePayment, addCheckin, deleteCheckin,
      addEnquiry, updateEnquiry, deleteEnquiry, savePlan, deletePlan, addExpense, deleteExpense,
      saveAssignment, deleteAssignment, saveProgress, deleteProgress, updateSettings, updateProfile,
    ],
  )

  return <DataContext.Provider value={value}>{children}</DataContext.Provider>
}

export function useData(): DataContextValue {
  const ctx = useContext(DataContext)
  if (!ctx) throw new Error('useData must be used inside DataProvider')
  return ctx
}
