import type { AppData, Checkin, Enquiry, Expense, Member, PayMethod, Payment, Plan } from './types'
import { addDays, addMonthsToKey, diffDays, fmtDate, localDateOf, monthKey, monthLabelFromKey, todayISO } from './format'

export type MemberState = 'active' | 'expiring' | 'due' | 'inactive'

export interface MemberStatusInfo {
  state: MemberState
  label: string
  /** Amount the member owes today (0 unless the plan has lapsed). */
  dueAmount: number
  daysLate: number
  daysLeft: number | null
  tone: 'green' | 'sun' | 'red' | 'muted'
}

export function memberStatus(member: Member, today: string = todayISO()): MemberStatusInfo {
  if (member.status === 'inactive') {
    return { state: 'inactive', label: 'Inactive', dueAmount: 0, daysLate: 0, daysLeft: null, tone: 'muted' }
  }
  if (!member.plan_end) {
    return {
      state: 'due',
      label: 'No plan',
      dueAmount: member.plan_amount,
      daysLate: 0,
      daysLeft: null,
      tone: 'sun',
    }
  }
  if (member.plan_end < today) {
    const daysLate = diffDays(member.plan_end, today)
    return {
      state: 'due',
      label: `${daysLate}d late`,
      dueAmount: member.plan_amount,
      daysLate,
      daysLeft: null,
      tone: 'red',
    }
  }
  const daysLeft = diffDays(today, member.plan_end)
  if (daysLeft <= 7) {
    return {
      state: 'expiring',
      label: daysLeft === 0 ? 'Ends today' : `${daysLeft}d left`,
      dueAmount: 0,
      daysLate: 0,
      daysLeft,
      tone: 'sun',
    }
  }
  return {
    state: 'active',
    label: 'Active',
    dueAmount: 0,
    daysLate: 0,
    daysLeft,
    tone: 'green',
  }
}

export function activeMembers(members: Member[]): Member[] {
  return members.filter((m) => m.status === 'active')
}

export function duesMembers(members: Member[], today: string = todayISO()): Member[] {
  return members
    .filter((m) => memberStatus(m, today).state === 'due')
    .sort((a, b) => memberStatus(b, today).daysLate - memberStatus(a, today).daysLate)
}

export function expiringMembers(members: Member[], today: string = todayISO(), within = 7): Member[] {
  const limit = addDays(today, within)
  return members
    .filter((m) => {
      if (m.status !== 'active' || !m.plan_end) return false
      return m.plan_end >= today && m.plan_end <= limit
    })
    .sort((a, b) => (a.plan_end || '').localeCompare(b.plan_end || ''))
}

export interface AbsentMember {
  member: Member
  daysAway: number
  lastSeen: string
  hasCheckedIn: boolean
}

/** Latest check-in timestamp per member. */
export function lastCheckinMap(checkins: Checkin[]): Map<number, string> {
  const map = new Map<number, string>()
  for (const c of checkins) {
    const prev = map.get(c.member_id)
    if (!prev || new Date(c.checked_in_at).getTime() > new Date(prev).getTime()) {
      map.set(c.member_id, c.checked_in_at)
    }
  }
  return map
}

/** Active members with no check-in for `days` days or more (or since joining). */
export function absentMembers(
  members: Member[],
  checkins: Checkin[],
  today: string = todayISO(),
  days = 10,
): AbsentMember[] {
  const lastMap = lastCheckinMap(checkins)
  const rows: AbsentMember[] = []
  for (const m of members) {
    if (m.status !== 'active') continue
    const lastTs = lastMap.get(m.id)
    const hasCheckedIn = Boolean(lastTs)
    const lastSeen = lastTs ? localDateOf(lastTs) : m.join_date
    const away = diffDays(lastSeen, today)
    if (away >= days) {
      rows.push({ member: m, daysAway: away, lastSeen, hasCheckedIn })
    }
  }
  return rows.sort((a, b) => b.daysAway - a.daysAway)
}

export function followUpsDue(enquiries: Enquiry[], today: string = todayISO()): Enquiry[] {
  return enquiries
    .filter((e) => (e.status === 'new' || e.status === 'contacted') && e.follow_up_on && e.follow_up_on <= today)
    .sort((a, b) => (a.follow_up_on || '').localeCompare(b.follow_up_on || ''))
}

export interface DashboardStats {
  collectedMonth: number
  collectedToday: number
  receiptsMonth: number
  expensesMonth: number
  profitMonth: number
  activeCount: number
  inactiveCount: number
  dues: Member[]
  duesTotal: number
  expiring: Member[]
  checkinsToday: number
  absent: AbsentMember[]
  followUps: Enquiry[]
}

export function dashboardStats(data: AppData, today: string = todayISO()): DashboardStats {
  const thisMonth = monthKey(today)
  let collectedMonth = 0
  let collectedToday = 0
  let receiptsMonth = 0
  for (const p of data.payments) {
    if (monthKey(p.paid_on) === thisMonth) {
      collectedMonth += p.amount
      receiptsMonth += 1
    }
    if (p.paid_on === today) collectedToday += p.amount
  }
  let expensesMonth = 0
  for (const e of data.expenses) {
    if (monthKey(e.spent_on) === thisMonth) expensesMonth += e.amount
  }
  const active = activeMembers(data.members)
  const dues = duesMembers(data.members, today)
  return {
    collectedMonth,
    collectedToday,
    receiptsMonth,
    expensesMonth,
    profitMonth: collectedMonth - expensesMonth,
    activeCount: active.length,
    inactiveCount: data.members.length - active.length,
    dues,
    duesTotal: dues.reduce((sum, m) => sum + m.plan_amount, 0),
    expiring: expiringMembers(data.members, today),
    checkinsToday: data.checkins.filter((c) => localDateOf(c.checked_in_at) === today).length,
    absent: absentMembers(data.members, data.checkins, today),
    followUps: followUpsDue(data.enquiries, today),
  }
}

export interface MonthPoint {
  key: string
  label: string
  fullLabel: string
  collected: number
  expenses: number
  profit: number
}

/** Oldest -> newest monthly collections and expenses for the last `months` months. */
export function monthlySeries(
  payments: Payment[],
  expenses: Expense[],
  months: number,
  today: string = todayISO(),
): MonthPoint[] {
  const current = monthKey(today)
  const points: MonthPoint[] = []
  for (let i = months - 1; i >= 0; i -= 1) {
    const key = addMonthsToKey(current, -i)
    points.push({
      key,
      label: shortMonth(key),
      fullLabel: monthLabelFromKey(key),
      collected: 0,
      expenses: 0,
      profit: 0,
    })
  }
  const byKey = new Map(points.map((p) => [p.key, p]))
  for (const p of payments) {
    const point = byKey.get(monthKey(p.paid_on))
    if (point) point.collected += p.amount
  }
  for (const e of expenses) {
    const point = byKey.get(monthKey(e.spent_on))
    if (point) point.expenses += e.amount
  }
  for (const point of points) point.profit = point.collected - point.expenses
  return points
}

function shortMonth(key: string): string {
  const [y, m] = key.split('-').map(Number)
  return new Intl.DateTimeFormat('en-IN', { month: 'short' }).format(new Date(y, m - 1, 1))
}

export function methodBreakdown(payments: Payment[]): { method: PayMethod; total: number; count: number }[] {
  const methods: PayMethod[] = ['cash', 'upi', 'card', 'other']
  return methods.map((method) => {
    const rows = payments.filter((p) => p.method === method)
    return { method, total: rows.reduce((sum, p) => sum + p.amount, 0), count: rows.length }
  })
}

export interface PlanMixRow {
  name: string
  count: number
  revenue: number
}

/** Active members grouped by their current plan. */
export function planMix(members: Member[], plans: Plan[]): PlanMixRow[] {
  const active = members.filter((m) => m.status === 'active')
  const rows = new Map<string, PlanMixRow>()
  for (const p of plans) rows.set(p.name, { name: p.name, count: 0, revenue: 0 })
  for (const m of active) {
    const name = m.plan_name || 'No plan'
    const row = rows.get(name) || { name, count: 0, revenue: 0 }
    row.count += 1
    row.revenue += m.plan_amount
    rows.set(name, row)
  }
  return Array.from(rows.values()).filter((r) => r.count > 0).sort((a, b) => b.count - a.count)
}

export function unpaidBalance(member: Member, today: string = todayISO()): number {
  return memberStatus(member, today).dueAmount
}

export function searchMembers(members: Member[], query: string): Member[] {
  const q = query.trim().toLowerCase()
  if (!q) return members
  const digits = q.replace(/\D/g, '')
  return members.filter((m) => {
    if (m.full_name.toLowerCase().includes(q)) return true
    if (m.phone.includes(digits || q)) return true
    if (m.email && m.email.toLowerCase().includes(q)) return true
    return false
  })
}

export function reminderMessage(template: string, gymName: string, member: Member, today: string = todayISO()): string {
  const info = memberStatus(member, today)
  const amount = info.dueAmount > 0 ? info.dueAmount : member.plan_amount
  return template
    .replaceAll('{name}', member.full_name.split(/\s+/)[0] || member.full_name)
    .replaceAll('{gym}', gymName)
    .replaceAll('{end}', member.plan_end ? fmtDate(member.plan_end) : 'today')
    .replaceAll('{amount}', String(Math.round(amount)))
}

export function dueBadgeText(member: Member): string {
  return member.plan_name ? `${member.plan_name} · ends ${fmtDate(member.plan_end)}` : 'No plan set'
}

export const ROLE_LABELS = { owner: 'Owner', staff: 'Staff', member: 'Member' } as const
