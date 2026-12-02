export const planStatuses = ['active', 'paused', 'completed'] as const
export type PlanStatus = (typeof planStatuses)[number]

export type TreatmentPlan = {
  id: string
  clinicId: string
  patientId: string
  doctorId: string
  focus: string
  goals: string[]
  interventions: string
  frequency: string
  startDate: string
  reviewDate: string
  status: PlanStatus
  notes: string
}

export type TreatmentPlanFormValues = {
  patientId: string
  focus: string
  goals: string
  interventions: string
  frequency: string
  startDate: string
  reviewDate: string
  status: PlanStatus
  notes: string
}
