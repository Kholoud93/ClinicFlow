export type PaymentMethod = 'cash' | 'card' | 'transfer' | 'instapay' | 'wallet'

export type DrawerMovement = {
  id: string
  kind: 'payment' | 'refund' | 'deposit' | 'withdraw'
  amount: number
  method: PaymentMethod
  patientName: string
  invoiceNumber: string | null
  at: string
}

export type CashClosing = {
  id: string
  closedByName: string
  from: string
  to: string
  expectedCash: number
  countedCash: number
  difference: number
  byMethod: Partial<Record<PaymentMethod, number>>
  movements: number
  notes: string
}

/** The shift that is still open: money in and out since the last closing. */
export type OpenShift = {
  from: string
  to: string
  expectedCash: number
  byMethod: Record<PaymentMethod, number>
  movements: DrawerMovement[]
  lastClosing: CashClosing | null
  ownerPhone: string
}

export type FollowUpDue = {
  appointmentId: string
  patientId: string
  patientName: string
  patientPhone: string
  patientFileNumber: number | null
  doctorId: string
  doctorName: string
  serviceName: string
  visitDate: string
  followUpOn: string
  contactedAt: string | null
}

export type FollowUpChange = { followUpOn?: string; contacted?: true; closed?: boolean }

export type DaySummary = {
  date: string
  visits: { booked: number; completed: number; noShow: number; cancelled: number; open: number }
  doctors: Array<{ doctorId: string; name: string; completed: number }>
  income: number
  byMethod: Record<PaymentMethod, number>
  expenses: number
  net: number
  newPatients: number
  tomorrow: { date: string; booked: number; firstTime: string | null }
}
