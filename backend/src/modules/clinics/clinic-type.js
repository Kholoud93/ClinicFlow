import { CLINIC_TYPE, clinicProfile } from '../../constants/clinic-types.js'
import { ApiError } from '../../utils/api-error.js'
import { Clinic } from './clinic.model.js'

const SHARED_ROLES = ['owner', 'admin', 'receptionist', 'accountant']

async function profileForClinic(clinicId) {
  const clinic = await Clinic.findById(clinicId).select('type')
  if (!clinic) {
    throw new ApiError(404, 'Clinic not found')
  }
  return clinicProfile(clinic.type || CLINIC_TYPE.MENTAL_HEALTH)
}

export async function assertClinicDepartment(clinicId, department) {
  if (!department) return
  const profile = await profileForClinic(clinicId)
  if (!profile.departments.includes(department)) {
    throw new ApiError(400, 'This department is not part of this clinic type')
  }
}

export async function assertClinicRecordType(clinicId, type) {
  if (!type) return
  const profile = await profileForClinic(clinicId)
  if (!profile.recordTypes.includes(type)) {
    throw new ApiError(400, 'This record type is not part of this clinic type')
  }
}

export async function assertClinicStaffRole(clinicId, role) {
  if (!role) return
  const profile = await profileForClinic(clinicId)
  if (!new Set([...SHARED_ROLES, ...profile.clinicianRoles]).has(role)) {
    throw new ApiError(400, 'This role is not part of this clinic type')
  }
}

export function assertSpecialtiesForType(type, specialties) {
  const allowed = new Set(clinicProfile(type || CLINIC_TYPE.MENTAL_HEALTH).departments)
  for (const item of specialties) {
    if (!allowed.has(item.department)) {
      throw new ApiError(400, 'This department is not part of this clinic type')
    }
  }
}
