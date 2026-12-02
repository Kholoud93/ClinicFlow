export type AppointmentStatus =
  | 'pending'
  | 'confirmed'
  | 'completed'
  | 'cancelled'
  | 'no-show'

export type BookingSource = 'reception' | 'online'

export type Appointment = {
  id: string
  clinicId: string
  patientId: string
  doctorId: string
  serviceId: string
  date: string
  time: string
  status: AppointmentStatus
  source: BookingSource
  reasonKey: string
  reason: string
}

export type AppointmentFormValues = {
  patientId: string
  doctorId: string
  serviceId: string
  date: string
  time: string
  status: AppointmentStatus
  source: BookingSource
  reason: string
}
