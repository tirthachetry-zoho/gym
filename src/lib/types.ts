// Shared domain types for Kaustav Fitness.

export type Role = 'owner' | 'staff' | 'member'
export type PayMethod = 'cash' | 'upi' | 'card' | 'other'
export type EnquiryStatus = 'new' | 'contacted' | 'joined' | 'closed'
export type EnquiryTime = 'morning' | 'evening' | 'flexible'
export type AssignmentKind = 'workout' | 'diet'
export type MemberStatus = 'active' | 'inactive'
export type CheckinSource = 'front_desk' | 'self' | 'kiosk'
export type Gender = 'female' | 'male' | 'other'

export interface GymSettings {
  gym_name: string
  tagline: string
  address: string
  phone: string
  email: string
  upi_id: string
  upi_name: string
  reminder_template: string
}

export interface Plan {
  id: number
  name: string
  duration_days: number
  price: number
  description: string | null
  active: boolean
  sort_order: number
}

export interface Member {
  id: number
  full_name: string
  phone: string
  email: string | null
  gender: Gender | null
  address: string | null
  emergency_contact: string | null
  notes: string | null
  join_date: string
  plan_id: number | null
  plan_name: string | null
  plan_amount: number
  plan_duration_days: number | null
  plan_start: string | null
  plan_end: string | null
  status: MemberStatus
  created_at?: string
}

export interface Payment {
  id: number
  member_id: number
  amount: number
  method: PayMethod
  paid_on: string
  period_start: string | null
  period_end: string | null
  note: string | null
  receipt_no: string | null
  created_at?: string
}

export interface Checkin {
  id: number
  member_id: number
  checked_in_at: string
  source: CheckinSource
  /** Only set on the client for offline-queued check-ins awaiting sync. */
  pending?: boolean
}

export interface Enquiry {
  id: number
  name: string
  phone: string
  interest: string
  preferred_time: EnquiryTime
  message: string | null
  status: EnquiryStatus
  follow_up_on: string | null
  created_at: string
}

export interface Expense {
  id: number
  category: string
  amount: number
  spent_on: string
  note: string | null
  created_at?: string
}

export interface Assignment {
  id: number
  member_id: number
  kind: AssignmentKind
  title: string
  content: string
  created_at?: string
}

export interface ProgressLog {
  id: number
  member_id: number
  logged_on: string
  weight_kg: number | null
  waist_cm: number | null
  body_fat_pct: number | null
  chest_cm: number | null
  height_cm: number | null
  notes: string | null
  created_at?: string
}

export interface Profile {
  user_id: string
  full_name: string
  email: string | null
  role: Role
  member_id: number | null
  deletion_requested_at: string | null
  created_at?: string
}

export interface AppData {
  settings: GymSettings
  plans: Plan[]
  members: Member[]
  payments: Payment[]
  checkins: Checkin[]
  enquiries: Enquiry[]
  expenses: Expense[]
  assignments: Assignment[]
  progress: ProgressLog[]
  profiles: Profile[]
}

export interface SessionUser {
  id: string
  email: string
  name: string
  role: Role
  memberId: number | null
  deletionRequestedAt?: string | null
  demo?: boolean
}

// ---------------------------------------------------------------------------
// Input shapes
// ---------------------------------------------------------------------------

export interface MemberInput {
  full_name: string
  phone: string
  email: string | null
  gender: Gender | null
  address: string | null
  emergency_contact: string | null
  notes: string | null
  join_date: string
  plan_id: number | null
  plan_name: string | null
  plan_amount: number
  plan_duration_days: number | null
  plan_start: string | null
  plan_end: string | null
  status: MemberStatus
}

export interface PaymentInput {
  member_id: number
  amount: number
  method: PayMethod
  paid_on: string
  period_start: string | null
  period_end: string | null
  note: string | null
  /** Receipt number generated on the client for the day's sequence. */
  receipt_no?: string
  /** Update the member's current plan period to the one just paid for. */
  update_member: boolean
  plan_id: number | null
  plan_name: string | null
  plan_duration_days: number | null
}

export interface CheckinInput {
  member_id: number
  checked_in_at?: string
  source: CheckinSource
}

export interface EnquiryInput {
  name: string
  phone: string
  interest: string
  preferred_time: EnquiryTime
  message: string | null
  follow_up_on: string | null
}

export interface PlanInput {
  name: string
  duration_days: number
  price: number
  description: string | null
  active: boolean
  sort_order: number
}

export interface ExpenseInput {
  category: string
  amount: number
  spent_on: string
  note: string | null
}

export interface AssignmentInput {
  member_id: number
  kind: AssignmentKind
  title: string
  content: string
}

export interface ProgressInput {
  member_id: number
  logged_on: string
  weight_kg: number | null
  waist_cm: number | null
  body_fat_pct: number | null
  chest_cm: number | null
  height_cm: number | null
  notes: string | null
}

export const DEFAULT_SETTINGS: GymSettings = {
  gym_name: 'Kaustav Fitness',
  tagline: 'Strength for every body.',
  address: 'Chapakhowa, Sadiya, Assam',
  phone: '',
  email: '',
  upi_id: 'kaustavfitness@upi',
  upi_name: 'Kaustav Fitness',
  reminder_template:
    'Namaste {name}, this is {gym}. Your membership ended on {end} and Rs {amount} is pending. Please renew at the front desk or pay via UPI. Thank you!',
}

export const ENQUIRY_INTERESTS = [
  'General enquiry',
  'Free trial',
  'Weight loss',
  'Strength training',
  'Cardio & endurance',
  'Personal training',
  'Diet consultation',
]

export const EXPENSE_CATEGORIES = [
  'Rent',
  'Electricity',
  'Salaries',
  'Equipment',
  'Maintenance',
  'Supplements',
  'Marketing',
  'Housekeeping',
  'Other',
]
