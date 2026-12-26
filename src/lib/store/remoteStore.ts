import { getBackend } from '../backend'
import { nullableNumber, toNumber } from '../format'
import {
  DEFAULT_SETTINGS,
  type AppData,
  type Assignment,
  type AssignmentInput,
  type Checkin,
  type CheckinInput,
  type Enquiry,
  type EnquiryInput,
  type Expense,
  type ExpenseInput,
  type GymSettings,
  type Member,
  type MemberInput,
  type Payment,
  type PaymentInput,
  type Plan,
  type PlanInput,
  type Profile,
  type ProgressInput,
  type ProgressLog,
  type Role,
} from '../types'
import { StoreError, type PaymentResult, type ProfilePatch, type Store } from './store'

type Row = Record<string, unknown>
type ApiResult = { data: unknown; error: unknown }

interface ApiError {
  code?: string
  message?: string
  status?: number
}

function mapError(error: unknown): StoreError {
  const e = (error ?? {}) as ApiError
  const code = e.code
  const message = e.message || ''
  const status = typeof e.status === 'number' ? e.status : 0
  const network =
    status === 0 ||
    /failed to fetch|fetch failed|networkerror|load failed|network request failed|aborted|timeout/i.test(message)
  if (network) {
    return new StoreError("Can't reach the server. Check your connection and try again.", {
      offline: true,
      code,
    })
  }
  if (code === '42501') {
    return new StoreError("Your account doesn't have permission to do that.", { code })
  }
  if (code === 'WRITE_CONFLICT') {
    return new StoreError("That change isn't allowed. Check the values and try again.", { code })
  }
  if (code === 'PGRST116') return new StoreError("That record couldn't be found.", { code })
  if (code === 'PGRST205') {
    return new StoreError("The gym database isn't ready yet. Please try again shortly.", { code })
  }
  if (code === 'DB_UNAVAILABLE' || code === 'DATABASE_UNAVAILABLE' || code === 'DATABASE_CONNECTION_LIMIT') {
    return new StoreError('The gym server is waking up. Please try again in a moment.', { code })
  }
  if (/permission denied/i.test(message)) {
    return new StoreError("Your account doesn't have permission to do that.", { code })
  }
  if (/invalid_credential|token|session/i.test(message) || /invalid_credential|401/i.test(code || '')) {
    return new StoreError('Your session has ended. Please sign in again.', { code })
  }
  return new StoreError(message || 'Something went wrong. Please try again.', { code })
}

async function run<T>(fn: () => Promise<T>): Promise<T> {
  try {
    return await fn()
  } catch (error) {
    if (error instanceof StoreError) throw error
    throw mapError(error)
  }
}

function rows<T>(result: ApiResult, emptyMessage: string): T[] {
  if (result.error) throw mapError(result.error)
  const data = result.data
  if (!Array.isArray(data) || data.length === 0) throw new StoreError(emptyMessage)
  return data as T[]
}

function firstRow<T>(result: ApiResult, emptyMessage = "That change wasn't saved. Please try again."): T {
  return rows<T>(result, emptyMessage)[0]
}

const text = (value: unknown): string => (typeof value === 'string' ? value : value == null ? '' : String(value))
const optText = (value: unknown): string | null => (value == null ? null : String(value))

function normMember(r: Row): Member {
  return {
    id: toNumber(r.id),
    full_name: text(r.full_name),
    phone: text(r.phone),
    email: optText(r.email),
    gender: (r.gender as Member['gender']) ?? null,
    address: optText(r.address),
    emergency_contact: optText(r.emergency_contact),
    notes: optText(r.notes),
    join_date: text(r.join_date),
    plan_id: r.plan_id == null ? null : toNumber(r.plan_id),
    plan_name: optText(r.plan_name),
    plan_amount: toNumber(r.plan_amount),
    plan_duration_days: r.plan_duration_days == null ? null : toNumber(r.plan_duration_days),
    plan_start: optText(r.plan_start),
    plan_end: optText(r.plan_end),
    status: (r.status as Member['status']) ?? 'active',
    created_at: optText(r.created_at) ?? undefined,
  }
}

function normPayment(r: Row): Payment {
  return {
    id: toNumber(r.id),
    member_id: toNumber(r.member_id),
    amount: toNumber(r.amount),
    method: (r.method as Payment['method']) ?? 'cash',
    paid_on: text(r.paid_on),
    period_start: optText(r.period_start),
    period_end: optText(r.period_end),
    note: optText(r.note),
    receipt_no: optText(r.receipt_no),
    created_at: optText(r.created_at) ?? undefined,
  }
}

function normCheckin(r: Row): Checkin {
  return {
    id: toNumber(r.id),
    member_id: toNumber(r.member_id),
    checked_in_at: text(r.checked_in_at),
    source: (r.source as Checkin['source']) ?? 'front_desk',
  }
}

function normEnquiry(r: Row): Enquiry {
  return {
    id: toNumber(r.id),
    name: text(r.name),
    phone: text(r.phone),
    interest: text(r.interest) || 'General enquiry',
    preferred_time: (r.preferred_time as Enquiry['preferred_time']) ?? 'flexible',
    message: optText(r.message),
    status: (r.status as Enquiry['status']) ?? 'new',
    follow_up_on: optText(r.follow_up_on),
    created_at: text(r.created_at),
  }
}

function normExpense(r: Row): Expense {
  return {
    id: toNumber(r.id),
    category: text(r.category),
    amount: toNumber(r.amount),
    spent_on: text(r.spent_on),
    note: optText(r.note),
    created_at: optText(r.created_at) ?? undefined,
  }
}

function normPlan(r: Row): Plan {
  return {
    id: toNumber(r.id),
    name: text(r.name),
    duration_days: toNumber(r.duration_days),
    price: toNumber(r.price),
    description: optText(r.description),
    active: Boolean(r.active),
    sort_order: toNumber(r.sort_order),
  }
}

function normAssignment(r: Row): Assignment {
  return {
    id: toNumber(r.id),
    member_id: toNumber(r.member_id),
    kind: (r.kind as Assignment['kind']) ?? 'workout',
    title: text(r.title),
    content: text(r.content),
    created_at: optText(r.created_at) ?? undefined,
  }
}

function normProgress(r: Row): ProgressLog {
  return {
    id: toNumber(r.id),
    member_id: toNumber(r.member_id),
    logged_on: text(r.logged_on),
    weight_kg: nullableNumber(r.weight_kg),
    waist_cm: nullableNumber(r.waist_cm),
    body_fat_pct: nullableNumber(r.body_fat_pct),
    chest_cm: nullableNumber(r.chest_cm),
    height_cm: nullableNumber(r.height_cm),
    notes: optText(r.notes),
    created_at: optText(r.created_at) ?? undefined,
  }
}

function normProfile(r: Row): Profile {
  return {
    user_id: text(r.user_id),
    full_name: text(r.full_name),
    email: optText(r.email),
    role: (r.role as Role) ?? 'member',
    member_id: r.member_id == null ? null : toNumber(r.member_id),
    deletion_requested_at: optText(r.deletion_requested_at),
    created_at: optText(r.created_at) ?? undefined,
  }
}

function normSettings(r: Row | undefined): GymSettings {
  if (!r) return { ...DEFAULT_SETTINGS }
  return {
    gym_name: text(r.gym_name) || DEFAULT_SETTINGS.gym_name,
    tagline: text(r.tagline) || DEFAULT_SETTINGS.tagline,
    address: text(r.address),
    phone: text(r.phone),
    email: text(r.email),
    upi_id: text(r.upi_id),
    upi_name: text(r.upi_name) || DEFAULT_SETTINGS.upi_name,
    reminder_template: text(r.reminder_template) || DEFAULT_SETTINGS.reminder_template,
  }
}

const asBody = (value: object): Record<string, unknown> => value as unknown as Record<string, unknown>

export class RemoteStore implements Store {
  readonly mode = 'remote' as const
  private readonly role: Role

  constructor(options: { role: Role }) {
    this.role = options.role
  }

  async load(): Promise<AppData> {
    return run(async () => {
      const backend = getBackend()
      const isOwner = this.role === 'owner'
      const get = async (table: string): Promise<Row[]> => {
        const result = await backend.from(table).select('*')
        if (result.error) throw mapError(result.error)
        return (result.data ?? []) as Row[]
      }

      const [settingsRows, planRows, memberRows, paymentRows, checkinRows, assignmentRows, progressRows, enquiryRows, expenseRows, profileRows] =
        await Promise.all([
          get('gym_settings'),
          get('plans'),
          get('members'),
          get('payments'),
          get('checkins'),
          get('assignments'),
          get('progress_logs'),
          isOwner ? get('enquiries') : Promise.resolve([] as Row[]),
          isOwner ? get('expenses') : Promise.resolve([] as Row[]),
          isOwner ? get('profiles') : Promise.resolve([] as Row[]),
        ])

      const plans = planRows.map(normPlan).sort((a, b) => a.sort_order - b.sort_order || a.id - b.id)
      const members = memberRows.map(normMember).sort((a, b) => a.full_name.localeCompare(b.full_name))
      const payments = paymentRows
        .map(normPayment)
        .sort((a, b) => b.paid_on.localeCompare(a.paid_on) || b.id - a.id)
      const checkins = checkinRows
        .map(normCheckin)
        .sort((a, b) => new Date(b.checked_in_at).getTime() - new Date(a.checked_in_at).getTime())
      const assignments = assignmentRows.map(normAssignment).sort((a, b) => a.id - b.id)
      const progress = progressRows
        .map(normProgress)
        .sort((a, b) => b.logged_on.localeCompare(a.logged_on) || b.id - a.id)
      const enquiries = enquiryRows.map(normEnquiry).sort((a, b) => b.created_at.localeCompare(a.created_at))
      const expenses = expenseRows.map(normExpense).sort((a, b) => b.spent_on.localeCompare(a.spent_on) || b.id - a.id)
      const profiles = profileRows.map(normProfile).sort((a, b) => {
        const rank: Record<Role, number> = { owner: 0, staff: 1, member: 2 }
        return rank[a.role] - rank[b.role] || a.full_name.localeCompare(b.full_name)
      })

      return {
        settings: normSettings(settingsRows[0]),
        plans,
        members,
        payments,
        checkins,
        enquiries,
        expenses,
        assignments,
        progress,
        profiles,
      }
    })
  }

  addMember(input: MemberInput): Promise<Member> {
    return run(async () => {
      const result = await getBackend().from('members').insert(asBody(input)).select()
      return normMember(firstRow<Row>(result))
    })
  }

  updateMember(id: number, patch: Partial<MemberInput>): Promise<Member> {
    return run(async () => {
      const result = await getBackend().from('members').update(asBody(patch)).eq('id', id).select()
      return normMember(firstRow<Row>(result, "That member couldn't be updated. You may not have permission."))
    })
  }

  deleteMember(id: number): Promise<void> {
    return run(async () => {
      const result = await getBackend().from('members').delete().eq('id', id).select()
      rows<Row>(result, "That member couldn't be deleted. You may not have permission.")
    })
  }

  collectPayment(input: PaymentInput): Promise<PaymentResult> {
    return run(async () => {
      const backend = getBackend()
      const row: Record<string, unknown> = {
        member_id: input.member_id,
        amount: input.amount,
        method: input.method,
        paid_on: input.paid_on,
        period_start: input.period_start,
        period_end: input.period_end,
        note: input.note,
      }
      if (input.receipt_no) row.receipt_no = input.receipt_no
      const inserted = await backend.from('payments').insert(row).select()
      const payment = normPayment(firstRow<Row>(inserted, "The payment couldn't be recorded. Please try again."))

      let member: Member | null = null
      if (input.update_member && input.period_start && input.period_end) {
        const updated = await backend
          .from('members')
          .update({
            plan_id: input.plan_id,
            plan_name: input.plan_name,
            plan_amount: input.amount,
            plan_duration_days: input.plan_duration_days,
            plan_start: input.period_start,
            plan_end: input.period_end,
            status: 'active',
          })
          .eq('id', input.member_id)
          .select()
        member = normMember(firstRow<Row>(updated, 'The payment was saved, but the member plan could not be updated.'))
      }
      return { payment, member }
    })
  }

  deletePayment(id: number): Promise<void> {
    return run(async () => {
      const result = await getBackend().from('payments').delete().eq('id', id).select()
      rows<Row>(result, "That payment couldn't be deleted. You may not have permission.")
    })
  }

  addCheckin(input: CheckinInput): Promise<Checkin> {
    return run(async () => {
      const row: Record<string, unknown> = { member_id: input.member_id, source: input.source }
      if (input.checked_in_at) row.checked_in_at = input.checked_in_at
      const result = await getBackend().from('checkins').insert(row).select()
      return normCheckin(firstRow<Row>(result, "The check-in couldn't be saved. Please try again."))
    })
  }

  deleteCheckin(id: number): Promise<void> {
    return run(async () => {
      const result = await getBackend().from('checkins').delete().eq('id', id).select()
      rows<Row>(result, "That check-in couldn't be deleted. You may not have permission.")
    })
  }

  addEnquiry(input: EnquiryInput): Promise<Enquiry> {
    return run(async () => {
      const result = await getBackend()
        .from('enquiries')
        .insert(asBody({ ...input, status: 'new' }))
        .select()
      return normEnquiry(firstRow<Row>(result, "The enquiry couldn't be saved. Please try again."))
    })
  }

  updateEnquiry(
    id: number,
    patch: Partial<Pick<Enquiry, 'status' | 'follow_up_on' | 'message' | 'interest'>>,
  ): Promise<Enquiry> {
    return run(async () => {
      const result = await getBackend().from('enquiries').update(asBody(patch)).eq('id', id).select()
      return normEnquiry(firstRow<Row>(result, "That enquiry couldn't be updated. You may not have permission."))
    })
  }

  deleteEnquiry(id: number): Promise<void> {
    return run(async () => {
      const result = await getBackend().from('enquiries').delete().eq('id', id).select()
      rows<Row>(result, "That enquiry couldn't be deleted. You may not have permission.")
    })
  }

  savePlan(input: PlanInput, id?: number): Promise<Plan> {
    return run(async () => {
      const backend = getBackend()
      const result = id
        ? await backend.from('plans').update(asBody(input)).eq('id', id).select()
        : await backend.from('plans').insert(asBody(input)).select()
      return normPlan(firstRow<Row>(result, "The plan couldn't be saved. Please try again."))
    })
  }

  deletePlan(id: number): Promise<void> {
    return run(async () => {
      const result = await getBackend().from('plans').delete().eq('id', id).select()
      rows<Row>(result, "That plan couldn't be deleted. You may not have permission.")
    })
  }

  addExpense(input: ExpenseInput): Promise<Expense> {
    return run(async () => {
      const result = await getBackend().from('expenses').insert(asBody(input)).select()
      return normExpense(firstRow<Row>(result, "The expense couldn't be saved. Please try again."))
    })
  }

  deleteExpense(id: number): Promise<void> {
    return run(async () => {
      const result = await getBackend().from('expenses').delete().eq('id', id).select()
      rows<Row>(result, "That expense couldn't be deleted. You may not have permission.")
    })
  }

  saveAssignment(input: AssignmentInput, id?: number): Promise<Assignment> {
    return run(async () => {
      const backend = getBackend()
      const result = id
        ? await backend.from('assignments').update(asBody(input)).eq('id', id).select()
        : await backend.from('assignments').insert(asBody(input)).select()
      return normAssignment(firstRow<Row>(result, "The fitness plan couldn't be saved. Please try again."))
    })
  }

  deleteAssignment(id: number): Promise<void> {
    return run(async () => {
      const result = await getBackend().from('assignments').delete().eq('id', id).select()
      rows<Row>(result, "That fitness plan couldn't be deleted. You may not have permission.")
    })
  }

  saveProgress(input: ProgressInput, id?: number): Promise<ProgressLog> {
    return run(async () => {
      const backend = getBackend()
      const result = id
        ? await backend.from('progress_logs').update(asBody(input)).eq('id', id).select()
        : await backend.from('progress_logs').insert(asBody(input)).select()
      return normProgress(firstRow<Row>(result, "The progress entry couldn't be saved. Please try again."))
    })
  }

  deleteProgress(id: number): Promise<void> {
    return run(async () => {
      const result = await getBackend().from('progress_logs').delete().eq('id', id).select()
      rows<Row>(result, "That progress entry couldn't be deleted. You may not have permission.")
    })
  }

  updateSettings(patch: Partial<GymSettings>): Promise<GymSettings> {
    return run(async () => {
      const result = await getBackend().from('gym_settings').update(asBody(patch)).eq('id', 1).select()
      const row = firstRow<Row>(result, "Settings couldn't be saved. Only the gym owner can edit them.")
      return normSettings(row)
    })
  }

  updateProfile(userId: string, patch: ProfilePatch): Promise<Profile> {
    return run(async () => {
      const result = await getBackend().from('profiles').update(asBody(patch)).eq('user_id', userId).select()
      return normProfile(firstRow<Row>(result, "That team member couldn't be updated. Only the owner can change roles."))
    })
  }

}
