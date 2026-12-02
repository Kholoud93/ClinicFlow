import { demoClinicId, seed } from './seed.ts'

export const mockPatients = seed.patients.filter((patient) => patient.clinicId === demoClinicId)
