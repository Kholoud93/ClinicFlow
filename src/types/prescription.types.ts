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
  diagnosis: string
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
  diagnosis: string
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

/** A spot on the printed pad, in percent of the page: x from the left, y from the top. */
export type PadPoint = { x: number; y: number }
export type PadBox = PadPoint & { w: number; h: number }

export type PadLayout = {
  name: PadPoint
  date: PadPoint
  diagnosis: PadPoint
  notes: PadPoint
  body: PadBox
  signature: PadPoint & { w: number }
}

/** The clinic's printed prescription pad. Image values are version stamps (null when none). */
export type PrescriptionPad = {
  background: number | null
  layout: PadLayout
  signatures: Record<string, number>
}
