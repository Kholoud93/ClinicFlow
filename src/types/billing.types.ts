import type { Currency } from './catalog.types.ts'
export const paymentMethods = ['cash', 'card', 'transfer', 'instapay', 'wallet'] as const
export type PaymentMethod = (typeof paymentMethods)[number]
/** An invoice can also be paid from the patient's prepaid balance. */
export const paymentSources = [...paymentMethods, 'balance'] as const
/** 'contract' is the insurer or company settling its share; staff never record it as a patient payment. */
export type PaymentSource = (typeof paymentSources)[number] | 'contract'

export type InvoiceStatus = 'paid' | 'partial' | 'unpaid' | 'overdue' | 'cancelled'

export type InvoiceItem = {
  descriptionKey: string
  description: string
  quantity: number
  unitPrice: number
}

export type Invoice = {
  id: string
  clinicId: string
  patientId: string
  appointmentId: string | null
  number: string
  issuedOn: string
  dueOn: string
  items: InvoiceItem[]
  /** A fixed amount off the items' sum. */
  discount: number
  currency: Currency
  voided?: boolean
  voidReason?: string
  /** Billed to a contract (insurer, company, syndicate): it pays contractShare, the patient the rest. */
  contractId?: string | null
  contractShare?: number
  coveragePercent?: number
  approvalNumber?: string
  claim?: { status: 'pending' | 'submitted' | 'paid' | 'rejected'; submittedOn: string; settledOn: string; rejectedAmount: number; note: string } | null
}

export type InvoiceFormValues = {
  patientId: string
  issuedOn: string
  dueOn: string
  items: InvoiceItem[]
  discount: number
  /** A new invoice's currency: the one of the services on it (never pounds and dollars mixed). */
  currency?: Currency
}

export type Payment = {
  id: string
  clinicId: string
  invoiceId: string
  amount: number
  method: PaymentSource
  paidOn: string
  /** A refund gives money back from the payment in `refundOf`. */
  kind: 'payment' | 'refund'
  refundOf: string | null
  /** Paid from the deposit taken when the visit was booked. */
  fromDeposit: boolean
  currency: Currency
  notes: string
}

export type RefundFormValues = {
  amount: number
  paidOn: string
  reason: string
  /** 'balance' puts the money back on the patient's account instead of handing it over. */
  method?: PaymentSource
}

export type BalanceEntry = {
  id: string
  kind: 'deposit' | 'withdraw' | 'use' | 'refund'
  amount: number
  method: PaymentSource
  date: string
  notes: string
  invoiceId: string | null
  invoiceNumber: string | null
}

export type PatientBalance = { balance: number; history: BalanceEntry[] }

export type BalanceEntryValues = { amount: number; method: PaymentMethod; date: string; notes: string }

export const expenseCategories = ['rent', 'salaries', 'utilities', 'supplies', 'marketing', 'maintenance', 'fees', 'other'] as const
export type ExpenseCategory = (typeof expenseCategories)[number]

export type Expense = {
  id: string
  category: ExpenseCategory
  description: string
  amount: number
  method: PaymentMethod
  paidOn: string
  notes: string
}

export type ExpenseFormValues = Omit<Expense, 'id'>

export type YearSummary = {
  year: number
  months: Array<{ month: string; income: number; expenses: number; net: number }>
  income: number
  expenses: number
  net: number
}

export type ProfitSummary = {
  from: string
  to: string
  received: number
  refunded: number
  income: number
  expenses: number
  expensesByCategory: Array<{ category: ExpenseCategory; value: number }>
  net: number
  /** What the period's sessions owe clinicians and staff, and what is left after paying them. */
  clinicianPay: number
  staffPay: number
  netAfterPay: number
  /** Dollars (online sessions priced in USD), never added to pounds. */
  usd: { income: number; clinicianPay: number; netAfterPay: number }
}

/** clinic-fixed: the clinic keeps `value` per session and the clinician takes the rest after staff cuts. */
export type ClinicianShare = { type: 'none' | 'percent' | 'fixed' | 'clinic-fixed'; value: number }

/** One charged session behind a clinician's earnings (the doctor's sheet). */
export type EarningSession = {
  appointmentId: string
  doctorId: string
  date: string
  patientName: string
  serviceId: string | null
  serviceName: string
  pulses: number | null
  pricePerPulse: number | null
  currency: 'EGP' | 'USD'
  value: number
  earned: number
  /** How much of the value is collected; the share's percent and what comes off first. */
  paid?: number
  percent?: number | null
  deduct?: number | null
  deductType?: 'fixed' | 'percent' | 'per-pulse' | null
}

export type ClinicianEarnings = {
  doctorId: string
  name: string
  share: ClinicianShare
  sessions: number
  unbilledSessions: number
  revenue: number
  earned: number
  /** A doctor profile of the clinic owner: their sessions are the owner's own. */
  isOwner: boolean
  /** Pay for online sessions; 'same' uses the clinic share. valueUsd is the amount on dollar sessions. */
  onlineShare: OnlineShare
  onlineSessions: number
  staffCuts: number
  clinicNet: number
  usd: { sessions: number; onlineSessions: number; revenue: number; earned: number; clinicNet: number }
  /** Clinics that pay on collected money: billed value, the share once all is paid, unpaid sessions, and paid-ahead share. */
  billed?: number
  expectedEarned?: number
  unpaidSessions?: number
  dueLater?: number
  dueLaterSessions?: number
}

export type OnlineShare = { type: 'same' | 'percent' | 'fixed' | 'clinic-fixed'; value: number; valueUsd: number }

export type EarningsMode = 'all' | 'online' | 'in-person'

/** A clinician's own sessions and pay for a period. */
export type MyEarnings = {
  from: string
  to: string
  mode: EarningsMode
  sessions: number
  unbilledSessions: number
  revenue: number
  earned: number
  usd: { revenue: number; earned: number }
  /** The clinic owner: their part is what is left after any share and the staff's cuts. */
  owner?: boolean
  /** False when the clinic hasn't set this clinician's pay yet. */
  hasShare?: boolean
  staffCuts?: number
  /** Paid on collected money: the share once every session is paid, and the share of sessions paid ahead. */
  onCollected?: boolean
  expectedEarned?: number
  unpaidSessions?: number
  dueLater?: number
  dueLaterSessions?: number
}

/** A staff member's fixed cut from every charged session. */
export type StaffCut = { userId: string; name: string; role: string; amount: number; onlineAmount: number; ownerAmount?: number | null }

export type StaffEarnings = StaffCut & { sessions: number; earned: number }

export type EarningsReport = {
  from: string
  to: string
  clinicians: ClinicianEarnings[]
  staff: StaffEarnings[]
  totalRevenue: number
  totalEarned: number
  totalStaff: number
  clinicNet: number
  mode: EarningsMode
  usd: { totalRevenue: number; totalEarned: number; clinicNet: number }
}

export type PaymentFormValues = {
  invoiceId: string
  amount: number
  method: (typeof paymentSources)[number]
  paidOn: string
}

/** A completed session that is neither invoiced nor covered by a package. */
export type UnbilledSession = {
  appointmentId: string
  patientId: string
  doctorId: string
  serviceId: string
  serviceName: string
  price: number
  /** The service's currency: the session is billed in it. */
  currency: Currency
  /** A pulse-charged session whose pulses aren't recorded yet; it can't be billed until they are. */
  needsPulses: boolean
  date: string
  time: string
}

export type UsdLedger = {
  from: string
  to: string
  totals: { invoices: number; invoiced: number; collected: number; due: number }
  byMethod: Record<string, number>
  invoices: Array<{
    invoiceId: string
    number: string
    issuedOn: string
    patientId: string
    patientName: string
    doctorName: string
    sessionDate: string
    mode: 'in-person' | 'online' | null
    description: string
    total: number
    paid: number
    due: number
  }>
  payments: Array<{ id: string; paidOn: string; invoiceId: string; number: string; patientName: string; method: string; kind: 'payment' | 'refund'; amount: number }>
}
