import { DEPARTMENT } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { buildMeta, parsePagination } from '../../utils/pagination.js'
import { assertCanReadPatient, scopeFilter } from '../clinical-access/clinical-access.js'
import { findClinicianForUser } from '../doctors/doctor.service.js'
import { Patient } from '../patients/patient.model.js'
import { PLAN_STATUS, TreatmentPlan } from './treatment-plan.model.js'

async function requireTherapist(clinicId, user) {
  const doctor = await findClinicianForUser(clinicId, user)
  if (!doctor || doctor.department !== DEPARTMENT.THERAPY) {
    throw new ApiError(403, 'Only a therapist in this clinic can write a treatment plan')
  }
  if (doctor.status !== 'active') {
    throw new ApiError(403, 'Your clinician profile is not active')
  }
  return doctor
}

async function assertPatient(clinicId, patientId) {
  const patient = await Patient.findOne({ _id: patientId, clinicId })
  if (!patient) throw new ApiError(400, 'Patient does not belong to this clinic')
  return patient
}

export async function createPlan(clinicId, user, input, scope = null) {
  const doctor = await requireTherapist(clinicId, user)
  // Only for a patient on the therapist's care team; writing one would otherwise add them to it.
  if (scope) assertCanReadPatient(scope, input.patientId, 'Patient not found')
  await assertPatient(clinicId, input.patientId)
  const plan = await TreatmentPlan.create({
    clinicId,
    patientId: input.patientId,
    doctorId: doctor._id,
    focus: input.focus,
    goals: input.goals,
    interventions: input.interventions || '',
    frequency: input.frequency,
    startDate: input.startDate,
    reviewDate: input.reviewDate,
    status: input.status || PLAN_STATUS.ACTIVE,
    notes: input.notes || '',
  })
  return plan.toSafeObject()
}

export async function listPlans(clinicId, scope, query) {
  const { page, limit, skip } = parsePagination(query)
  const filter = { clinicId }
  if (query.patientId) filter.patientId = query.patientId
  if (query.status) filter.status = query.status
  if (!scopeFilter(scope, filter)) {
    return { items: [], meta: buildMeta({ page, limit, total: 0 }) }
  }
  const [items, total] = await Promise.all([
    TreatmentPlan.find(filter).sort({ reviewDate: 1, startDate: -1 }).skip(skip).limit(limit),
    TreatmentPlan.countDocuments(filter),
  ])
  return {
    items: items.map((item) => item.toSafeObject()),
    meta: buildMeta({ page, limit, total }),
  }
}

export async function getPlan(clinicId, scope, planId) {
  const plan = await TreatmentPlan.findOne({ _id: planId, clinicId })
  if (!plan) throw new ApiError(404, 'Treatment plan not found')
  assertCanReadPatient(scope, plan.patientId, 'Treatment plan not found')
  return plan.toSafeObject()
}

export async function updatePlan(clinicId, user, planId, input, scope = null) {
  // The therapist who wrote it, or the clinic owner or an admin.
  const oversight = Boolean(scope?.all)
  const doctor = oversight ? null : await requireTherapist(clinicId, user)
  const plan = await TreatmentPlan.findOne({ _id: planId, clinicId })
  if (!plan) throw new ApiError(404, 'Treatment plan not found')
  if (doctor && plan.doctorId.toString() !== doctor._id.toString()) {
    throw new ApiError(403, 'Only the therapist who wrote this plan can change it')
  }
  delete input.doctorId
  if (input.patientId && input.patientId !== plan.patientId.toString()) {
    if (scope) assertCanReadPatient(scope, input.patientId, 'Patient not found')
    await assertPatient(clinicId, input.patientId)
  }
  Object.assign(plan, input)
  await plan.save()
  return plan.toSafeObject()
}

export async function deletePlan(clinicId, user, planId, { oversight = false } = {}) {
  const doctor = oversight ? null : await requireTherapist(clinicId, user)
  const plan = await TreatmentPlan.findOne({ _id: planId, clinicId })
  if (!plan) throw new ApiError(404, 'Treatment plan not found')
  if (doctor && plan.doctorId.toString() !== doctor._id.toString()) {
    throw new ApiError(403, 'Only the therapist who wrote this plan can delete it')
  }
  const patientId = plan.patientId.toString()
  await plan.deleteOne()
  return { id: planId, patientId }
}
