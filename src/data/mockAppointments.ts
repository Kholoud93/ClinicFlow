import { demoClinicId, seed } from './seed.ts'

export const mockAppointments = seed.appointments.filter((appointment) => appointment.clinicId === demoClinicId)
