import type {
  AppData,
  Assignment,
  Checkin,
  Enquiry,
  Expense,
  Member,
  Payment,
  Plan,
  Profile,
  ProgressLog,
} from './types'
import { DEFAULT_SETTINGS } from './types'
import { GYM_TEMPLATES } from './templates'
import { addDays, parseISODate, receiptNoFor, toISODate, todayISO } from './format'

export const DEMO_OWNER_ID = 'demo-owner'
export const DEMO_STAFF_ID = 'demo-staff'
export const DEMO_MEMBER_ID = 'demo-member'
export const DEMO_OWNER_EMAIL = 'owner@demo.kaustavfitness.app'
export const DEMO_STAFF_EMAIL = 'ankita.saikia@example.com'
export const DEMO_MEMBER_EMAIL = 'rituraj.gogoi@example.com'

const templateContent = (id: string) => GYM_TEMPLATES.find((t) => t.id === id)?.content ?? ''

/** Build a fresh, realistic demo branch anchored to today's date. */
export function buildDemoData(today: string = todayISO()): AppData {
  const day = (offset: number) => addDays(today, offset)
  const at = (offset: number, hours: number, minutes: number) => {
    const d = parseISODate(day(offset))
    d.setHours(hours, minutes, 0, 0)
    return d.toISOString()
  }
  const minutesAgo = (minutes: number) => new Date(Date.now() - minutes * 60_000).toISOString()
  const monthsBack = (n: number, dayOfMonth: number) => {
    const [y, m] = today.split('-').map(Number)
    const d = new Date(y, m - 1 - n, 1)
    const last = new Date(d.getFullYear(), d.getMonth() + 1, 0).getDate()
    d.setDate(Math.min(dayOfMonth, last))
    return toISODate(d)
  }

  // --- Plans ---------------------------------------------------------------
  const plans: Plan[] = [
    { id: 1, name: 'Monthly', duration_days: 30, price: 1200, description: 'Full gym access for 30 days.', active: true, sort_order: 1 },
    { id: 2, name: 'Quarterly', duration_days: 90, price: 3200, description: 'Three months of training, billed once.', active: true, sort_order: 2 },
    { id: 3, name: 'Half-yearly', duration_days: 180, price: 6000, description: 'Six months of strength, cardio and classes.', active: true, sort_order: 3 },
    { id: 4, name: 'Annual', duration_days: 365, price: 10800, description: 'Best value: a full year of fitness.', active: true, sort_order: 4 },
  ]
  const planByName = (name: string) => plans.find((p) => p.name === name)

  // --- Members -------------------------------------------------------------
  type MemberSeed = [
    id: number,
    name: string,
    phone: string,
    email: string | null,
    gender: 'female' | 'male',
    planName: string,
    startOffset: number,
    status: 'active' | 'inactive',
    joinOffset: number,
    address: string,
    note: string | null,
  ]

  const memberSeeds: MemberSeed[] = [
    [1, 'Rituraj Gogoi', '9864012345', DEMO_MEMBER_EMAIL, 'male', 'Monthly', -12, 'active', -72, 'Borguri, Chapakhowa', 'Prefers evening sessions.'],
    [2, 'Pallabi Baruah', '9864023456', 'pallabi.baruah@example.com', 'female', 'Quarterly', -101, 'active', -200, 'Sadiya town', 'Knee-friendly lower body exercises.'],
    [3, 'Mridul Hazarika', '9864034567', null, 'male', 'Monthly', -33, 'active', -120, 'Chapakhowa', null],
    [4, 'Jintu Moran', '9864045678', null, 'male', 'Half-yearly', -175, 'active', -300, 'Doom Dooma', null],
    [5, 'Rupali Chetia', '9864056789', null, 'female', 'Annual', -40, 'active', -400, 'Sadiya', 'Works shifts; prefers morning workouts.'],
    [6, 'Bikash Tanti', '9864067890', null, 'male', 'Monthly', -56, 'active', -160, 'Chapakhowa', null],
    [7, 'Manash Pegu', '9864078901', null, 'male', 'Monthly', -28, 'active', -90, 'Sadiya', null],
    [8, 'Anjali Doley', '9864089012', null, 'female', 'Quarterly', -150, 'inactive', -250, 'Chapakhowa', 'Moved out of town for studies.'],
    [9, 'Kaushik Roy', '9864090123', 'kaushik.roy@example.com', 'male', 'Monthly', -4, 'active', -4, 'Tinsukia', null],
    [10, 'Dipika Borah', '9864101234', 'dipika.borah@example.com', 'female', 'Quarterly', -6, 'active', -6, 'Sadiya', null],
    [11, 'Nayanmoni Saikia', '9864112345', null, 'female', 'Half-yearly', -2, 'active', -2, 'Chapakhowa', null],
    [12, 'Bijoy Krishna', '9864123456', null, 'male', 'Monthly', 0, 'active', 0, 'Sadiya town', 'Walk-in joined today.'],
    [13, 'Hemanta Bora', '9864134567', 'hemanta.bora@example.com', 'male', 'Quarterly', 0, 'active', 0, 'Chapakhowa', null],
  ]

  const members: Member[] = memberSeeds.map(([id, name, phone, email, gender, planName, startOffset, status, joinOffset, address, note]) => {
    const plan = planByName(planName)!
    const planStart = day(startOffset)
    const planEnd = addDays(planStart, plan.duration_days - 1)
    return {
      id,
      full_name: name,
      phone,
      email,
      gender,
      address,
      emergency_contact: null,
      notes: note,
      join_date: day(joinOffset),
      plan_id: plan.id,
      plan_name: plan.name,
      plan_amount: plan.price,
      plan_duration_days: plan.duration_days,
      plan_start: planStart,
      plan_end: planEnd,
      status,
    }
  })

  // --- Payments ------------------------------------------------------------
  type PaymentSeed = [
    memberId: number,
    amount: number,
    method: 'cash' | 'upi' | 'card',
    offset: number,
    startOffset: number,
    durationDays: number,
    note?: string,
  ]

  const paymentSeeds: PaymentSeed[] = [
    [1, 1200, 'upi', -72, -72, 30],
    [1, 1200, 'cash', -42, -42, 30],
    [1, 1200, 'upi', -12, -12, 30],
    [2, 3200, 'cash', -191, -191, 90],
    [2, 3200, 'upi', -101, -101, 90],
    [3, 1200, 'cash', -93, -93, 30],
    [3, 1200, 'upi', -63, -63, 30],
    [3, 1200, 'cash', -33, -33, 30],
    [4, 6000, 'upi', -175, -175, 180],
    [5, 6000, 'cash', -220, -220, 180],
    [5, 10800, 'upi', -40, -40, 365],
    [6, 1200, 'cash', -86, -86, 30],
    [6, 1200, 'upi', -56, -56, 30],
    [7, 1200, 'upi', -88, -88, 30],
    [7, 1200, 'cash', -58, -58, 30],
    [7, 1200, 'upi', -28, -28, 30],
    [8, 3200, 'upi', -240, -240, 90],
    [8, 3200, 'cash', -150, -150, 90],
    [9, 1200, 'upi', -4, -4, 30, 'Joined this week'],
    [10, 3200, 'upi', -6, -6, 90],
    [11, 6000, 'upi', -2, -2, 180],
    [12, 1200, 'cash', 0, 0, 30, 'Joined today'],
    [13, 3200, 'upi', 0, 0, 90, 'Joined today'],
  ]

  const payments: Payment[] = []
  for (const [memberId, amount, method, offset, startOffset, durationDays, note] of paymentSeeds) {
    const paidOn = day(offset)
    const periodStart = day(startOffset)
    payments.push({
      id: payments.length + 1,
      member_id: memberId,
      amount,
      method,
      paid_on: paidOn,
      period_start: periodStart,
      period_end: addDays(periodStart, durationDays - 1),
      note: note ?? null,
      receipt_no: receiptNoFor(payments, paidOn),
    })
  }

  // --- Check-ins -----------------------------------------------------------
  const checkins: Checkin[] = []
  const addCheckin = (memberId: number, iso: string, source: Checkin['source'] = 'front_desk') => {
    checkins.push({ id: checkins.length + 1, member_id: memberId, checked_in_at: iso, source })
  }

  addCheckin(1, minutesAgo(75))
  addCheckin(1, at(-1, 18, 40))
  addCheckin(1, at(-2, 7, 5))
  addCheckin(1, at(-4, 18, 30))
  addCheckin(1, at(-6, 7, 10))
  addCheckin(1, at(-8, 18, 45))

  addCheckin(2, at(-1, 10, 15))
  addCheckin(2, at(-3, 10, 5))
  addCheckin(2, at(-5, 10, 20))

  addCheckin(3, minutesAgo(160))
  addCheckin(3, at(-2, 19, 10))
  addCheckin(3, at(-4, 19, 0))

  addCheckin(4, minutesAgo(230))
  addCheckin(4, at(-1, 7, 30))
  addCheckin(4, at(-3, 7, 25))

  addCheckin(5, at(-16, 8, 30))

  addCheckin(6, at(-23, 19, 15))

  addCheckin(7, at(-1, 18, 5))
  addCheckin(7, at(-2, 18, 20))
  addCheckin(7, at(-5, 18, 10))

  addCheckin(8, at(-60, 11, 0))

  addCheckin(9, at(-3, 8, 45))
  addCheckin(9, at(-1, 8, 50))

  addCheckin(10, at(-1, 17, 30))
  addCheckin(10, at(-3, 17, 25))
  addCheckin(10, at(-5, 17, 40))

  addCheckin(11, at(-1, 9, 30))

  // --- Expenses ------------------------------------------------------------
  const expenses: Expense[] = []
  const addExpense = (category: string, amount: number, spentOn: string, note: string | null) => {
    expenses.push({ id: expenses.length + 1, category, amount, spent_on: spentOn, note })
  }
  for (let m = 5; m >= 0; m -= 1) {
    addExpense('Rent', 8000, monthsBack(m, 1), 'Gym premises rent')
    addExpense('Electricity', 1800 + (m % 3) * 150, monthsBack(m, 6), null)
  }
  addExpense('Housekeeping', 1000, monthsBack(0, 20), 'Weekly cleaning')
  addExpense('Housekeeping', 1000, monthsBack(1, 20), 'Weekly cleaning')
  addExpense('Equipment', 4500, monthsBack(2, 14), 'Treadmill belt replacement')
  addExpense('Supplements', 3200, monthsBack(3, 11), 'Resale stock restock')

  // --- Enquiries -----------------------------------------------------------
  const enquiries: Enquiry[] = [
    {
      id: 1,
      name: 'Bhaskar Jyoti Nath',
      phone: '9864201234',
      interest: 'Weight loss',
      preferred_time: 'evening',
      message: 'Looking to lose 8 kg before my wedding.',
      status: 'new',
      follow_up_on: today,
      created_at: at(-1, 11, 20),
    },
    {
      id: 2,
      name: 'Priyanka Kalita',
      phone: '9864212345',
      interest: 'Free trial',
      preferred_time: 'morning',
      message: 'Can I try a Zumba session first?',
      status: 'new',
      follow_up_on: today,
      created_at: at(-2, 17, 5),
    },
    {
      id: 3,
      name: 'Imran Ali',
      phone: '9864223456',
      interest: 'Strength training',
      preferred_time: 'flexible',
      message: null,
      status: 'contacted',
      follow_up_on: day(2),
      created_at: at(-4, 12, 40),
    },
    {
      id: 4,
      name: 'Junmoni Phukan',
      phone: '9864234567',
      interest: 'General enquiry',
      preferred_time: 'evening',
      message: 'What are the gym timings?',
      status: 'joined',
      follow_up_on: null,
      created_at: at(-9, 16, 10),
    },
  ]

  // --- Fitness assignments and progress ------------------------------------
  const assignments: Assignment[] = [
    { id: 1, member_id: 1, kind: 'workout', title: 'Rituraj — fat-loss starter', content: templateContent('fat-loss-starter') },
    { id: 2, member_id: 1, kind: 'diet', title: 'Rituraj — high-protein veg chart', content: templateContent('diet-veg-high-protein') },
    { id: 3, member_id: 2, kind: 'workout', title: 'Pallabi — strength foundation', content: templateContent('strength-foundation') },
    { id: 4, member_id: 2, kind: 'diet', title: 'Pallabi — low-carb veg chart', content: templateContent('diet-fat-loss-veg') },
    { id: 5, member_id: 3, kind: 'diet', title: 'Mridul — non-veg high-protein chart', content: templateContent('diet-nonveg-high-protein') },
    { id: 6, member_id: 4, kind: 'workout', title: 'Jintu — lean muscle split', content: templateContent('lean-muscle-split') },
  ]

  const progress: ProgressLog[] = [
    { id: 1, member_id: 1, logged_on: day(-33), weight_kg: 84.5, waist_cm: 38.5, body_fat_pct: 28.2, chest_cm: 40.5, height_cm: 173, notes: 'Starting point' },
    { id: 2, member_id: 1, logged_on: day(-19), weight_kg: 82.9, waist_cm: 37.2, body_fat_pct: 27.0, chest_cm: 40.5, height_cm: 173, notes: 'Energy is better, walking daily' },
    { id: 3, member_id: 1, logged_on: day(-5), weight_kg: 81.4, waist_cm: 36.0, body_fat_pct: 25.8, chest_cm: 41.0, height_cm: 173, notes: 'Clothes are fitting better' },
    { id: 4, member_id: 2, logged_on: day(-27), weight_kg: 68.2, waist_cm: 34.0, body_fat_pct: 31.0, chest_cm: 36.0, height_cm: 158, notes: 'Starting point' },
    { id: 5, member_id: 2, logged_on: day(-6), weight_kg: 66.5, waist_cm: 32.8, body_fat_pct: 29.4, chest_cm: 36.0, height_cm: 158, notes: 'Slow and steady' },
    { id: 6, member_id: 3, logged_on: day(-14), weight_kg: 78.0, waist_cm: 36.5, body_fat_pct: 25.5, chest_cm: 40.0, height_cm: 170, notes: 'Baseline' },
  ]

  // --- Demo login profiles --------------------------------------------------
  const profiles: Profile[] = [
    { user_id: DEMO_OWNER_ID, full_name: 'Kaustav', email: DEMO_OWNER_EMAIL, role: 'owner', member_id: null, deletion_requested_at: null },
    { user_id: DEMO_STAFF_ID, full_name: 'Ankita Saikia', email: DEMO_STAFF_EMAIL, role: 'staff', member_id: null, deletion_requested_at: null },
    { user_id: DEMO_MEMBER_ID, full_name: 'Rituraj Gogoi', email: DEMO_MEMBER_EMAIL, role: 'member', member_id: 1, deletion_requested_at: null },
  ]

  return {
    settings: { ...DEFAULT_SETTINGS },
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
}
