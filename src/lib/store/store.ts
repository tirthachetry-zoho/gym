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
  Role,
} from '../types'

export class StoreError extends Error {
  readonly offline: boolean
  readonly code?: string

  constructor(message: string, options: { offline?: boolean; code?: string } = {}) {
    super(message)
    this.name = 'StoreError'
    this.offline = options.offline ?? false
    this.code = options.code
  }
}

export interface PaymentResult {
  payment: Payment
  member: Member | null
}

export interface ProfilePatch {
  role?: Role
  member_id?: number | null
  deletion_requested_at?: string | null
  full_name?: string
}

/**
 * One interface, two implementations: the remote gym database (Amplify Gen 3
 * backend, row level security per user) and the local demo branch stored in
 * localStorage.
 */
export interface Store {
  readonly mode: 'remote' | 'demo'
  load(): Promise<AppData>
  addMember(input: MemberInput): Promise<Member>
  updateMember(id: number, patch: Partial<MemberInput>): Promise<Member>
  deleteMember(id: number): Promise<void>
  collectPayment(input: PaymentInput): Promise<PaymentResult>
  deletePayment(id: number): Promise<void>
  addCheckin(input: CheckinInput): Promise<Checkin>
  deleteCheckin(id: number): Promise<void>
  addEnquiry(input: EnquiryInput): Promise<Enquiry>
  updateEnquiry(
    id: number,
    patch: Partial<Pick<Enquiry, 'status' | 'follow_up_on' | 'message' | 'interest'>>,
  ): Promise<Enquiry>
  deleteEnquiry(id: number): Promise<void>
  savePlan(input: PlanInput, id?: number): Promise<Plan>
  deletePlan(id: number): Promise<void>
  addExpense(input: ExpenseInput): Promise<Expense>
  deleteExpense(id: number): Promise<void>
  saveAssignment(input: AssignmentInput, id?: number): Promise<Assignment>
  deleteAssignment(id: number): Promise<void>
  saveProgress(input: ProgressInput, id?: number): Promise<ProgressLog>
  deleteProgress(id: number): Promise<void>
  updateSettings(patch: Partial<GymSettings>): Promise<GymSettings>
  updateProfile(userId: string, patch: ProfilePatch): Promise<Profile>
}

export function errorMessage(error: unknown): string {
  if (error instanceof StoreError) return error.message
  if (error instanceof Error) return error.message
  return 'Something went wrong. Please try again.'
}

export function isOfflineError(error: unknown): boolean {
  return error instanceof StoreError && error.offline
}
