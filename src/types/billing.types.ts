export const paymentMethods = ['cash', 'card', 'transfer', 'instapay', 'wallet'] as const
export type PaymentMethod = (typeof paymentMethods)[number]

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
  voided?: boolean
  voidReason?: string
}

export type InvoiceFormValues = {
  patientId: string
  issuedOn: string
  dueOn: string
  items: InvoiceItem[]
  discount: number
}

export type Payment = {
  id: string
  clinicId: string
  invoiceId: string
  amount: number
  method: PaymentMethod
  paidOn: string
  /** A refund gives money back from the payment in `refundOf`. */
  kind: 'payment' | 'refund'
  refundOf: string | null
  notes: string
}

export type RefundFormValues = {
  amount: number
  paidOn: string
  reason: string
}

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

export type ProfitSummary = {
  from: string
  to: string
  received: number
  refunded: number
  income: number
  expenses: number
  expensesByCategory: Array<{ category: ExpenseCategory; value: number }>
  net: number
}

export type ClinicianShare = { type: 'none' | 'percent' | 'fixed'; value: number }

export type ClinicianEarnings = {
  doctorId: string
  name: string
  share: ClinicianShare
  sessions: number
  unbilledSessions: number
  revenue: number
  earned: number
}

export type EarningsReport = {
  from: string
  to: string
  clinicians: ClinicianEarnings[]
  totalEarned: number
}

export type PaymentFormValues = {
  invoiceId: string
  amount: number
  method: PaymentMethod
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
  date: string
  time: string
}
