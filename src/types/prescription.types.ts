export type PrescriptionItem = {
  drugName: string
  strength: string
  form: string
  dose: string
  frequency: string
  duration: string
  instructions: string
}

export type PrescriptionStatus = 'active' | 'cancelled'

export type Prescription = {
  id: string
  clinicId: string
  patientId: string
  doctorId: string
  recordId: string | null
  reference: string
  date: string
  items: PrescriptionItem[]
  notes: string
  status: PrescriptionStatus
  cancelledAt: string | null
  cancelReason: string
}

export type PrescriptionFormValues = {
  patientId: string
  recordId: string
  date: string
  items: PrescriptionItem[]
  notes: string
}

export function emptyPrescriptionItem(): PrescriptionItem {
  return { drugName: '', strength: '', form: '', dose: '', frequency: '', duration: '', instructions: '' }
}

/** A drug on the clinic's own list, suggested when writing a prescription. */
export type ClinicDrug = {
  id: string
  name: string
  ingredient: string
  strength: string
  form: string
  dose: string
  frequency: string
  duration: string
  instructions: string
  hidden: boolean
  uses: number
}

export type ClinicDrugValues = Omit<ClinicDrug, 'id' | 'uses'>
