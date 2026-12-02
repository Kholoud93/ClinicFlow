import { ApiError } from '../../utils/api-error.js'
import { buildMeta, parsePagination } from '../../utils/pagination.js'
import { Patient } from './patient.model.js'

function digits(value) {
  return String(value).replace(/\D/g, '')
}

export async function createPatient(clinicId, input) {
  const phoneDigits = digits(input.phone)
  const existing = await Patient.findOne({ clinicId, phoneDigits })
  if (existing) {
    throw new ApiError(409, 'A patient with this phone already exists in this clinic')
  }

  const patient = await Patient.create({
    clinicId,
    firstName: input.firstName,
    lastName: input.lastName,
    email: input.email || '',
    phone: input.phone,
    phoneDigits,
    dateOfBirth: input.dateOfBirth,
    gender: input.gender,
    status: input.status || 'active',
    notes: input.notes || '',
  })

  return patient.toSafeObject()
}

export async function listPatients(clinicId, query) {
  const { page, limit, skip } = parsePagination(query)
  const filter = { clinicId }
  if (query.status && query.status !== 'all') {
    filter.status = query.status
  }
  if (query.search) {
    const search = query.search.trim()
    filter.$or = [
      { firstName: new RegExp(search, 'i') },
      { lastName: new RegExp(search, 'i') },
      { email: new RegExp(search, 'i') },
      { phone: new RegExp(search, 'i') },
      { phoneDigits: digits(search) },
    ]
  }

  const [items, total] = await Promise.all([
    Patient.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Patient.countDocuments(filter),
  ])

  return {
    items: items.map((item) => item.toSafeObject()),
    meta: buildMeta({ page, limit, total }),
  }
}

export async function getPatient(clinicId, patientId) {
  const patient = await Patient.findOne({ _id: patientId, clinicId })
  if (!patient) {
    throw new ApiError(404, 'Patient not found')
  }
  return patient.toSafeObject()
}

export async function updatePatient(clinicId, patientId, input) {
  const patient = await Patient.findOne({ _id: patientId, clinicId })
  if (!patient) {
    throw new ApiError(404, 'Patient not found')
  }

  if (input.phone) {
    const phoneDigits = digits(input.phone)
    const duplicate = await Patient.findOne({
      clinicId,
      phoneDigits,
      _id: { $ne: patientId },
    })
    if (duplicate) {
      throw new ApiError(409, 'A patient with this phone already exists in this clinic')
    }
    patient.phone = input.phone
    patient.phoneDigits = phoneDigits
  }

  if (input.firstName !== undefined) patient.firstName = input.firstName
  if (input.lastName !== undefined) patient.lastName = input.lastName
  if (input.email !== undefined) patient.email = input.email
  if (input.dateOfBirth !== undefined) patient.dateOfBirth = input.dateOfBirth
  if (input.gender !== undefined) patient.gender = input.gender
  if (input.status !== undefined) patient.status = input.status
  if (input.notes !== undefined) patient.notes = input.notes

  await patient.save()
  return patient.toSafeObject()
}

export async function findOrCreateOnlinePatient(clinicId, input) {
  const phoneDigits = digits(input.phone)
  let patient = await Patient.findOne({ clinicId, phoneDigits })
  if (patient) {
    return patient
  }

  patient = await Patient.create({
    clinicId,
    firstName: input.firstName,
    lastName: input.lastName,
    email: input.email || '',
    phone: input.phone,
    phoneDigits,
    dateOfBirth: input.dateOfBirth,
    gender: input.gender,
    status: 'active',
    notes: '',
  })
  return patient
}
