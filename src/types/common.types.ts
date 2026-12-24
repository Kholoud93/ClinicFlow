export type ThemeMode = 'light' | 'dark'

export type SelectOption = {
  label: string
  value: string
}

export type SessionRole = 'clinic' | 'platform'

export type SessionUser = {
  name: string
  email: string
  role: SessionRole
  clinicId: string | null
  token?: string
  /** Public address of the profile photo; '' or missing = show the initial. */
  photo?: string
}

export type AppNotification = {
  id: string
  type: 'patient-arrived' | 'session-started' | 'session-finished' | 'patient-confirmed' | 'patient-cancelled' | 'doctor-absent' | 'doctor-back' | 'test-booked' | 'patient-assigned' | 'online-booked'
  appointmentId: string | null
  patientId: string | null
  patientName: string
  doctorName: string
  /** The booked test's name, on a test booked from the site. */
  serviceName?: string
  /** Who made the change (a patient handed to a clinician). */
  byName?: string
  /** The visit's day and time, on notices about a booking. */
  visitDate: string
  visitTime: string
  /** How many visits the notice covers (a clinician's day off). */
  count?: number
  createdAt: string
  read: boolean
}
