export type MedicalRecord = {
  id: string
  clinicId: string
  patientId: string
  doctorId: string
  date: string
  reasonKey: string
  reason: string
  diagnosisKey: string
  diagnosis: string
  notesKey: string
  notes: string
  treatment: string
  bloodPressure: string
  heartRate: number
  temperature: number
}

export type MedicalRecordFormValues = {
  patientId: string
  doctorId: string
  date: string
  reason: string
  diagnosis: string
  notes: string
  treatment: string
  bloodPressure: string
  heartRate: number
  temperature: number
}
