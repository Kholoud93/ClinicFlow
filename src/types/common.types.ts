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
  type: 'patient-arrived' | 'session-started' | 'session-finished'
  appointmentId: string | null
  patientId: string | null
  patientName: string
  doctorName: string
  createdAt: string
  read: boolean
}
