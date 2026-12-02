import { ApiError } from '../../utils/api-error.js'
import { buildMeta, parsePagination } from '../../utils/pagination.js'
import { Appointment } from '../appointments/appointment.model.js'
import { Doctor } from '../doctors/doctor.model.js'
import { Patient } from '../patients/patient.model.js'
import { DEPARTMENT } from '../../constants/roles.js'
import { MedicalRecord, PSYCHIATRIC_RECORD_TYPES } from './medical-record.model.js'

async function assertLinks(clinicId, input) {
  const [patient, doctor] = await Promise.all([
    Patient.findOne({ _id: input.patientId, clinicId }),
    Doctor.findOne({ _id: input.doctorId, clinicId }),
  ])
  if (!patient) throw new ApiError(400, 'Patient does not belong to this clinic')
  if (!doctor) throw new ApiError(400, 'Doctor does not belong to this clinic')
  if (PSYCHIATRIC_RECORD_TYPES.includes(input.type) && doctor.department !== DEPARTMENT.PSYCHIATRY) {
    throw new ApiError(400, 'Psychiatric notes must be written by a psychiatry clinician')
  }

  if (input.appointmentId) {
    const appointment = await Appointment.findOne({
      _id: input.appointmentId,
      clinicId,
      patientId: input.patientId,
    })
    if (!appointment) {
      throw new ApiError(400, 'Appointment does not belong to this clinic patient')
    }
  }
}

export async function createRecord(clinicId, input) {
  await assertLinks(clinicId, input)
  const record = await MedicalRecord.create({
    clinicId,
    patientId: input.patientId,
    doctorId: input.doctorId,
    appointmentId: input.appointmentId || null,
    type: input.type,
    date: input.date,
    reason: input.reason || '',
    historyOfPresentIllness: input.historyOfPresentIllness || '',
    mentalStatus: input.mentalStatus || {},
    risk: input.risk || {},
    diagnosis: input.diagnosis,
    diagnosisCode: input.diagnosisCode || '',
    notes: input.notes || '',
    treatment: input.treatment || '',
    bloodPressure: input.bloodPressure || '',
    heartRate: input.heartRate ?? null,
    temperature: input.temperature ?? null,
  })
  return record.toSafeObject()
}

export async function listRecords(clinicId, query) {
  const { page, limit, skip } = parsePagination(query)
  const filter = { clinicId }
  if (query.patientId) filter.patientId = query.patientId
  if (query.doctorId) filter.doctorId = query.doctorId
  if (query.type) filter.type = query.type

  const [items, total] = await Promise.all([
    MedicalRecord.find(filter).sort({ date: -1 }).skip(skip).limit(limit),
    MedicalRecord.countDocuments(filter),
  ])

  return {
    items: items.map((item) => item.toSafeObject()),
    meta: buildMeta({ page, limit, total }),
  }
}

export async function getRecord(clinicId, recordId) {
  const record = await MedicalRecord.findOne({ _id: recordId, clinicId })
  if (!record) {
    throw new ApiError(404, 'Medical record not found')
  }
  return record.toSafeObject()
}

export async function updateRecord(clinicId, recordId, input) {
  const record = await MedicalRecord.findOne({ _id: recordId, clinicId })
  if (!record) {
    throw new ApiError(404, 'Medical record not found')
  }

  const next = {
    patientId: input.patientId || record.patientId.toString(),
    doctorId: input.doctorId || record.doctorId.toString(),
    appointmentId: input.appointmentId !== undefined ? input.appointmentId : record.appointmentId?.toString(),
    type: input.type || record.type,
  }
  await assertLinks(clinicId, next)
  const { mentalStatus, risk, ...rest } = input
  Object.assign(record, rest)
  // Merge partial sub-documents instead of replacing them.
  if (mentalStatus) record.mentalStatus = { ...record.toSafeObject().mentalStatus, ...mentalStatus }
  if (risk) record.risk = { ...record.toSafeObject().risk, ...risk }
  await record.save()
  return record.toSafeObject()
}
