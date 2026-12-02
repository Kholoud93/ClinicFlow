export type PatientStatus = 'active' | 'inactive'
export type PatientGender = 'female' | 'male'

export type Patient = {
  id: string
  clinicId: string
  firstName: string
  lastName: string
  email: string
  phone: string
  dateOfBirth: string
  gender: PatientGender
  status: PatientStatus
  notesKey: string
  notes: string
  createdAt: string
}

export type PatientFormValues = {
  firstName: string
  lastName: string
  email: string
  phone: string
  dateOfBirth: string
  gender: PatientGender
  status: PatientStatus
  notes: string
}
