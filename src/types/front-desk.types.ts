export type PaymentMethod = 'cash' | 'card' | 'transfer' | 'instapay' | 'wallet'

export type DrawerMovement = {
  id: string
  kind: 'payment' | 'refund' | 'deposit' | 'withdraw'
  amount: number
  method: PaymentMethod
  patientName: string
  invoiceNumber: string | null
  /** Dollar payments (sessions priced in USD) are counted apart from the drawer's pounds. */
  currency?: 'EGP' | 'USD'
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
  byMethodUsd?: Record<PaymentMethod, number>
  movements: DrawerMovement[]
  lastClosing: CashClosing | null
  ownerPhone: string
}

export type QueueScreenPatient = { name: string; fileNumber: number | null; turnNumber?: number | null }

/** The waiting-room screen: per clinician, who is in and who is next. */
export type QueueScreen = {
  clinic: { name: string; logo: string }
  date: string
  doctors: Array<{
    doctorId: string
    name: string
    inSession: QueueScreenPatient[]
    waiting: Array<QueueScreenPatient & { waitMinutes: number }>
  }>
}

export type VisitDetails = {
  email: string
  address: string
  dateOfBirth: string
  emergencyContact: { name: string; relationship: string; phone: string }
}

/** What a patient sees on their own visit page. */
export type PatientVisit = {
  clinic: { name: string; slug?: string; logo: string; phone: string; address: string; mapsUrl: string }
  visit: {
    date: string
    startTime: string
    byArrival?: boolean
    endTime: string
    status: string
    mode: 'in-person' | 'online'
    meetingUrl: string
    doctorName: string
    serviceName: string
    reference: string
    canConfirm: boolean
    canCancel: boolean
    doctorOff?: boolean
  }
  queue: { ahead: number; waitMinutes: number; inSession: boolean; booked?: boolean } | null
  /** `arrived`: their number by arrival, for a clinician seen in arrival order. */
  dayTurn?: { number: number; total: number; arrived?: boolean } | null
  /** Booked from the site on a file already on record: the details form is left out. */
  detailsLocked?: boolean
  bills: Array<{ number: string; issuedOn: string; currency?: 'EGP' | 'USD'; total: number; paid: number; remaining: number }>
  patient: VisitDetails & { firstName: string }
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

/** A visit cancelled because its clinician called off the day, for the desk to message the patient. */
export type DayOffVisit = {
  id: string
  date: string
  startTime: string
  doctorId: string
  doctorName: string
  patientName: string
  patientPhone: string
  messagedAt: string | null
}

/** A day a clinician called off, with how many visits it cancelled. */
/** canUndo: this member may take the day back (the clinician, the owner or an admin, or the desk for a clinician with no login). */
export type DayOff = { doctorId: string; doctorName: string; date: string; count: number; canUndo: boolean }
