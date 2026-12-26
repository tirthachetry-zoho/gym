import { receiptNoFor, todayISO } from '../format'
import { buildDemoData } from '../seed'
import type {
  AppData,
  Assignment,
  AssignmentInput,
  Checkin,
  CheckinInput,
  Enquiry,
  EnquiryInput,
  Expense,
  ExpenseInput,
  GymSettings,
  Member,
  MemberInput,
  Payment,
  PaymentInput,
  Plan,
  PlanInput,
  Profile,
  ProgressInput,
  ProgressLog,
} from '../types'
import { StoreError, type PaymentResult, type ProfilePatch, type Store } from './store'

const DATA_KEY = 'kf.demo.data.v1'

interface DemoFile {
  seededOn: string
  data: AppData
}

/**
 * Local demo branch stored in localStorage. A fresh sample gym is generated for
 * each calendar day so the dashboard always has today's check-ins and
 * meaningful due dates; "Reset demo data" regenerates it on demand.
 */
export class DemoStore implements Store {
  readonly mode = 'demo' as const
  private data: AppData

  constructor() {
    this.data = DemoStore.readOrSeed()
  }

  private static readOrSeed(): AppData {
    try {
      const raw = localStorage.getItem(DATA_KEY)
      if (raw) {
        const parsed = JSON.parse(raw) as DemoFile
        if (parsed?.seededOn === todayISO() && parsed.data && Array.isArray(parsed.data.members)) {
          return parsed.data
        }
      }
    } catch {
      // Corrupt or unavailable storage: fall through to a fresh demo branch.
    }
    return DemoStore.seed()
  }

  private static seed(): AppData {
    const fresh = buildDemoData()
    DemoStore.persist(fresh)
    return fresh
  }

  private static persist(data: AppData): void {
    try {
      localStorage.setItem(DATA_KEY, JSON.stringify({ seededOn: todayISO(), data } satisfies DemoFile))
    } catch {
      // Private browsing / quota: the demo still works for this session.
    }
  }

  private commit(next: AppData): void {
    this.data = next
    DemoStore.persist(next)
  }

  private static nextId(list: { id: number }[]): number {
    return list.reduce((max, row) => Math.max(max, row.id), 0) + 1
  }

  static getDemoProfile(userId: string): Profile | null {
    try {
      const raw = localStorage.getItem(DATA_KEY)
      if (!raw) return null
      const parsed = JSON.parse(raw) as DemoFile
      return parsed?.data?.profiles?.find((p) => p.user_id === userId) ?? null
    } catch {
      return null
    }
  }

  static resetDemo(): AppData {
    return DemoStore.seed()
  }

  static markDeletion(userId: string): void {
    try {
      const raw = localStorage.getItem(DATA_KEY)
      if (!raw) return
      const parsed = JSON.parse(raw) as DemoFile
      if (!parsed?.data) return
      parsed.data = {
        ...parsed.data,
        profiles: parsed.data.profiles.map((p) =>
          p.user_id === userId ? { ...p, deletion_requested_at: p.deletion_requested_at ?? new Date().toISOString() } : p,
        ),
      }
      localStorage.setItem(DATA_KEY, JSON.stringify(parsed))
    } catch {
      // Ignore storage failures for the demo.
    }
  }

  async load(): Promise<AppData> {
    return this.data
  }

  reset(): AppData {
    const fresh = DemoStore.resetDemo()
    this.data = fresh
    return fresh
  }

  async addMember(input: MemberInput): Promise<Member> {
    const member: Member = {
      ...input,
      id: DemoStore.nextId(this.data.members),
      created_at: new Date().toISOString(),
    }
    this.commit({ ...this.data, members: [...this.data.members, member] })
    return member
  }

  async updateMember(id: number, patch: Partial<MemberInput>): Promise<Member> {
    const existing = this.data.members.find((m) => m.id === id)
    if (!existing) throw new StoreError('That member could not be found.')
    const updated: Member = { ...existing, ...patch }
    this.commit({
      ...this.data,
      members: this.data.members.map((m) => (m.id === id ? updated : m)),
    })
    return updated
  }

  async deleteMember(id: number): Promise<void> {
    this.commit({
      ...this.data,
      members: this.data.members.filter((m) => m.id !== id),
      payments: this.data.payments.filter((p) => p.member_id !== id),
      checkins: this.data.checkins.filter((c) => c.member_id !== id),
      assignments: this.data.assignments.filter((a) => a.member_id !== id),
      progress: this.data.progress.filter((p) => p.member_id !== id),
      profiles: this.data.profiles.map((p) => (p.member_id === id ? { ...p, member_id: null } : p)),
    })
  }

  async collectPayment(input: PaymentInput): Promise<PaymentResult> {
    const receipt = input.receipt_no || receiptNoFor(this.data.payments, input.paid_on)
    const payment: Payment = {
      id: DemoStore.nextId(this.data.payments),
      member_id: input.member_id,
      amount: input.amount,
      method: input.method,
      paid_on: input.paid_on,
      period_start: input.period_start,
      period_end: input.period_end,
      note: input.note,
      receipt_no: receipt,
      created_at: new Date().toISOString(),
    }
    let member: Member | null = null
    const members = this.data.members.map((m) => {
      if (m.id !== input.member_id) return m
      if (!input.update_member || !input.period_start || !input.period_end) {
        member = m
        return m
      }
      member = {
        ...m,
        plan_id: input.plan_id,
        plan_name: input.plan_name,
        plan_amount: input.amount,
        plan_duration_days: input.plan_duration_days,
        plan_start: input.period_start,
        plan_end: input.period_end,
        status: 'active',
      }
      return member
    })
    this.commit({
      ...this.data,
      payments: [...this.data.payments, payment],
      members,
    })
    return { payment, member }
  }

  async deletePayment(id: number): Promise<void> {
    this.commit({ ...this.data, payments: this.data.payments.filter((p) => p.id !== id) })
  }

  async addCheckin(input: CheckinInput): Promise<Checkin> {
    const checkin: Checkin = {
      id: DemoStore.nextId(this.data.checkins),
      member_id: input.member_id,
      checked_in_at: input.checked_in_at ?? new Date().toISOString(),
      source: input.source,
    }
    this.commit({ ...this.data, checkins: [checkin, ...this.data.checkins] })
    return checkin
  }

  async deleteCheckin(id: number): Promise<void> {
    this.commit({ ...this.data, checkins: this.data.checkins.filter((c) => c.id !== id) })
  }

  async addEnquiry(input: EnquiryInput): Promise<Enquiry> {
    const enquiry: Enquiry = {
      ...input,
      id: DemoStore.nextId(this.data.enquiries),
      status: 'new',
      created_at: new Date().toISOString(),
    }
    this.commit({ ...this.data, enquiries: [enquiry, ...this.data.enquiries] })
    return enquiry
  }

  async updateEnquiry(
    id: number,
    patch: Partial<Pick<Enquiry, 'status' | 'follow_up_on' | 'message' | 'interest'>>,
  ): Promise<Enquiry> {
    const existing = this.data.enquiries.find((e) => e.id === id)
    if (!existing) throw new StoreError('That enquiry could not be found.')
    const updated: Enquiry = { ...existing, ...patch }
    this.commit({
      ...this.data,
      enquiries: this.data.enquiries.map((e) => (e.id === id ? updated : e)),
    })
    return updated
  }

  async deleteEnquiry(id: number): Promise<void> {
    this.commit({ ...this.data, enquiries: this.data.enquiries.filter((e) => e.id !== id) })
  }

  async savePlan(input: PlanInput, id?: number): Promise<Plan> {
    if (id) {
      const existing = this.data.plans.find((p) => p.id === id)
      if (!existing) throw new StoreError('That plan could not be found.')
      const updated: Plan = { ...existing, ...input }
      this.commit({ ...this.data, plans: this.data.plans.map((p) => (p.id === id ? updated : p)) })
      return updated
    }
    const plan: Plan = { ...input, id: DemoStore.nextId(this.data.plans) }
    this.commit({ ...this.data, plans: [...this.data.plans, plan] })
    return plan
  }

  async deletePlan(id: number): Promise<void> {
    this.commit({
      ...this.data,
      plans: this.data.plans.filter((p) => p.id !== id),
      members: this.data.members.map((m) => (m.plan_id === id ? { ...m, plan_id: null } : m)),
    })
  }

  async addExpense(input: ExpenseInput): Promise<Expense> {
    const expense: Expense = {
      ...input,
      id: DemoStore.nextId(this.data.expenses),
      created_at: new Date().toISOString(),
    }
    this.commit({ ...this.data, expenses: [expense, ...this.data.expenses] })
    return expense
  }

  async deleteExpense(id: number): Promise<void> {
    this.commit({ ...this.data, expenses: this.data.expenses.filter((e) => e.id !== id) })
  }

  async saveAssignment(input: AssignmentInput, id?: number): Promise<Assignment> {
    if (id) {
      const existing = this.data.assignments.find((a) => a.id === id)
      if (!existing) throw new StoreError('That fitness plan could not be found.')
      const updated: Assignment = { ...existing, ...input }
      this.commit({
        ...this.data,
        assignments: this.data.assignments.map((a) => (a.id === id ? updated : a)),
      })
      return updated
    }
    const assignment: Assignment = {
      ...input,
      id: DemoStore.nextId(this.data.assignments),
      created_at: new Date().toISOString(),
    }
    this.commit({ ...this.data, assignments: [...this.data.assignments, assignment] })
    return assignment
  }

  async deleteAssignment(id: number): Promise<void> {
    this.commit({ ...this.data, assignments: this.data.assignments.filter((a) => a.id !== id) })
  }

  async saveProgress(input: ProgressInput, id?: number): Promise<ProgressLog> {
    if (id) {
      const existing = this.data.progress.find((p) => p.id === id)
      if (!existing) throw new StoreError('That progress entry could not be found.')
      const updated: ProgressLog = { ...existing, ...input }
      this.commit({
        ...this.data,
        progress: this.data.progress.map((p) => (p.id === id ? updated : p)),
      })
      return updated
    }
    const log: ProgressLog = {
      ...input,
      id: DemoStore.nextId(this.data.progress),
      created_at: new Date().toISOString(),
    }
    this.commit({ ...this.data, progress: [log, ...this.data.progress] })
    return log
  }

  async deleteProgress(id: number): Promise<void> {
    this.commit({ ...this.data, progress: this.data.progress.filter((p) => p.id !== id) })
  }

  async updateSettings(patch: Partial<GymSettings>): Promise<GymSettings> {
    const settings: GymSettings = { ...this.data.settings, ...patch }
    this.commit({ ...this.data, settings })
    return settings
  }

  async updateProfile(userId: string, patch: ProfilePatch): Promise<Profile> {
    const existing = this.data.profiles.find((p) => p.user_id === userId)
    if (!existing) throw new StoreError('That team member could not be found.')
    if (existing.role === 'owner' && patch.role && patch.role !== 'owner') {
      const otherOwners = this.data.profiles.filter((p) => p.role === 'owner' && p.user_id !== userId)
      if (otherOwners.length === 0) throw new StoreError('At least one owner is required.')
    }
    const updated: Profile = { ...existing, ...patch }
    this.commit({
      ...this.data,
      profiles: this.data.profiles.map((p) => (p.user_id === userId ? updated : p)),
    })
    return updated
  }
}
