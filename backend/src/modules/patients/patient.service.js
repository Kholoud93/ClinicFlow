import { ApiError } from '../../utils/api-error.js'
import { buildMeta, parsePagination } from '../../utils/pagination.js'
import { Appointment } from '../appointments/appointment.model.js'
import { Invoice } from '../invoices/invoice.model.js'
import { MedicalRecord } from '../medical-records/medical-record.model.js'
import { PatientPackage } from '../packages/package.model.js'
import { CreditEntry } from '../payments/credit.model.js'
import { Prescription } from '../prescriptions/prescription.model.js'
import { TreatmentPlan } from '../treatment-plans/treatment-plan.model.js'
import { normalizeImportRow } from './patient-import.js'
import { Patient, RISK_FLAG_LEVELS } from './patient.model.js'

function digits(value) {
  return String(value).replace(/\D/g, '')
}

function escapeRegExp(value) {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&')
}

function today() {
  return new Date().toISOString().slice(0, 10)
}

function contactFrom(input) {
  return {
    name: input?.name || '',
    relationship: input?.relationship || '',
    phone: input?.phone || '',
  }
}

export async function createPatient(clinicId, input, view = {}) {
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
    address: input.address || '',
    nationalId: input.nationalId || '',
    emergencyContact: contactFrom(input.emergencyContact),
    referralSource: input.referralSource || '',
  })

  return patient.toSafeObject(view)
}

/**
 * Imports patients from another system's spreadsheet. With `dryRun` nothing
 * is saved: every row comes back with what would happen to it, so staff can
 * fix the file first. A phone number that already belongs to a patient in
 * this clinic (or appears earlier in the file) is skipped, never merged.
 */
export async function importPatients(clinicId, rows, { dryRun = false } = {}) {
  const today = new Date().toISOString().slice(0, 10)
  const parsed = rows.map((row) => ({ line: row.line, ...normalizeImportRow(row, today) }))
  const phoneDigits = parsed.map((item) => item.value.phoneDigits).filter(Boolean)
  const existing = new Set(
    (await Patient.find({ clinicId, phoneDigits: { $in: phoneDigits } }, 'phoneDigits').lean()).map((item) => item.phoneDigits),
  )

  const seen = new Set()
  const results = parsed.map(({ line, value, errors, warnings }) => {
    let status = 'ready'
    let duplicateOf = ''
    if (errors.length > 0) {
      status = 'invalid'
    } else if (existing.has(value.phoneDigits)) {
      status = 'duplicate'
      duplicateOf = 'existing'
    } else if (seen.has(value.phoneDigits)) {
      status = 'duplicate'
      duplicateOf = 'file'
    }
    if (value.phoneDigits) seen.add(value.phoneDigits)
    return { line, status, duplicateOf, errors, warnings, value }
  })

  const ready = results.filter((item) => item.status === 'ready')
  if (!dryRun && ready.length > 0) {
    await Patient.insertMany(
      ready.map(({ value }) => ({ ...value, clinicId, status: 'active' })),
      { ordered: true },
    )
    ready.forEach((item) => {
      item.status = 'created'
    })
  }

  const count = (status) => results.filter((item) => item.status === status).length
  return {
    dryRun,
    total: results.length,
    ready: dryRun ? ready.length : 0,
    created: dryRun ? 0 : ready.length,
    duplicates: count('duplicate'),
    invalid: count('invalid'),
    // Of the patients being imported, those still missing a birth date or gender.
    incomplete: results.filter((item) => (item.status === 'ready' || item.status === 'created') && item.warnings.includes('incomplete')).length,
    rows: results.map(({ line, status, duplicateOf, errors, warnings, value }) => ({
      line,
      status,
      duplicateOf,
      errors,
      warnings,
      firstName: value.firstName,
      lastName: value.lastName,
      phone: value.phone,
      dateOfBirth: value.dateOfBirth,
      gender: value.gender,
    })),
  }
}

export async function listPatients(clinicId, query, view = {}) {
  const { page, limit, skip } = parsePagination(query)
  const filter = { clinicId }
  if (query.status && query.status !== 'all') {
    filter.status = query.status
  }
  if (query.risk) {
    filter['riskFlag.level'] = query.risk === 'flagged' ? { $in: ['moderate', 'high'] } : query.risk
  }
  if (query.search) {
    const search = escapeRegExp(query.search.trim())
    const searchDigits = digits(query.search)
    filter.$or = [
      { firstName: new RegExp(search, 'i') },
      { lastName: new RegExp(search, 'i') },
      { email: new RegExp(search, 'i') },
      { phone: new RegExp(search, 'i') },
      ...(searchDigits ? [{ phoneDigits: searchDigits }] : []),
    ]
  }

  const [items, total] = await Promise.all([
    Patient.find(filter).sort({ createdAt: -1 }).skip(skip).limit(limit),
    Patient.countDocuments(filter),
  ])

  return {
    items: items.map((item) => item.toSafeObject(view)),
    meta: buildMeta({ page, limit, total }),
  }
}

async function findPatient(clinicId, patientId) {
  const patient = await Patient.findOne({ _id: patientId, clinicId })
  if (!patient) {
    throw new ApiError(404, 'Patient not found')
  }
  return patient
}

export async function getPatient(clinicId, patientId, view = {}) {
  const patient = await findPatient(clinicId, patientId)
  return patient.toSafeObject(view)
}

export async function updatePatient(clinicId, patientId, input, view = {}) {
  const patient = await findPatient(clinicId, patientId)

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
  if (input.address !== undefined) patient.address = input.address
  if (input.nationalId !== undefined) patient.nationalId = input.nationalId
  if (input.emergencyContact !== undefined) patient.emergencyContact = contactFrom(input.emergencyContact)
  if (input.referralSource !== undefined) patient.referralSource = input.referralSource

  await patient.save()
  return patient.toSafeObject(view)
}

export async function addConsent(clinicId, patientId, user, input, view = {}) {
  const patient = await findPatient(clinicId, patientId)
  if (input.givenOn > today()) {
    throw new ApiError(400, 'Consent date cannot be in the future')
  }
  patient.consents.push({
    type: input.type,
    givenOn: input.givenOn,
    recordedBy: user._id,
    recordedByName: user.fullName,
  })
  await patient.save()
  return patient.toSafeObject(view)
}

export async function withdrawConsent(clinicId, patientId, consentId, user, view = {}) {
  const patient = await findPatient(clinicId, patientId)
  const consent = patient.consents.id(consentId)
  if (!consent) {
    throw new ApiError(404, 'Consent not found')
  }
  if (consent.withdrawnAt) {
    throw new ApiError(409, 'This consent was already withdrawn')
  }
  consent.withdrawnAt = new Date()
  consent.withdrawnByName = user.fullName
  await patient.save()
  return patient.toSafeObject(view)
}

// A clinician sets the flag by hand (e.g. after a phone call, or to clear it).
export async function setRiskFlag(clinicId, patientId, user, input, view = {}) {
  const patient = await findPatient(clinicId, patientId)
  patient.riskFlag = {
    level: input.level,
    note: input.note || '',
    source: 'manual',
    sourceRecordId: null,
    sourceDate: today(),
    updatedAt: new Date(),
    updatedByName: user.fullName,
  }
  await patient.save()
  return patient.toSafeObject(view)
}

function highestRisk(risk) {
  return ['suicide', 'selfHarm', 'harmToOthers']
    .map((key) => risk?.[key] || 'none')
    .reduce((highest, level) => (RISK_FLAG_LEVELS.indexOf(level) > RISK_FLAG_LEVELS.indexOf(highest) ? level : highest), 'none')
}

/**
 * Keeps the patient's flag in step with the newest risk assessment. A note
 * only moves the flag when it is at least as recent as whatever set it last
 * (an older note being edited does not override a newer assessment).
 */
export async function syncRiskFlagFromRecord(clinicId, record, user) {
  const patient = await Patient.findOne({ _id: record.patientId, clinicId })
  if (!patient) {
    return
  }
  const flag = patient.riskFlag || {}
  const sameRecord = flag.sourceRecordId && flag.sourceRecordId.toString() === record._id.toString()
  if (!sameRecord && flag.sourceDate && record.date < flag.sourceDate) {
    return
  }
  patient.riskFlag = {
    level: highestRisk(record.risk),
    note: record.risk?.notes || '',
    source: 'note',
    sourceRecordId: record._id,
    sourceDate: record.date,
    updatedAt: new Date(),
    updatedByName: user.fullName,
  }
  await patient.save()
}

/**
 * Raises (never lowers) the flag after a positive answer on a questionnaire's
 * self-harm item, so the care team reviews it. A clinician can lower it later.
 */
export async function raiseRiskFlagFromMeasure(clinicId, patientId, { level, date, byName }) {
  const patient = await Patient.findOne({ _id: patientId, clinicId })
  if (!patient) {
    return
  }
  const current = patient.riskFlag?.level || 'none'
  if (RISK_FLAG_LEVELS.indexOf(level) <= RISK_FLAG_LEVELS.indexOf(current)) {
    return
  }
  patient.riskFlag = {
    level,
    note: '',
    source: 'measure',
    sourceRecordId: null,
    sourceDate: date,
    updatedAt: new Date(),
    updatedByName: byName,
  }
  await patient.save()
}

export async function deletePatient(clinicId, patientId) {
  const patient = await Patient.findOne({ _id: patientId, clinicId })
  if (!patient) {
    throw new ApiError(404, 'Patient not found')
  }
  const filter = { clinicId, patientId }
  const counts = await Promise.all([
    Appointment.countDocuments(filter),
    MedicalRecord.countDocuments(filter),
    Invoice.countDocuments(filter),
    Prescription.countDocuments(filter),
    TreatmentPlan.countDocuments(filter),
    PatientPackage.countDocuments(filter),
    CreditEntry.countDocuments(filter),
  ])
  if (counts.some((count) => count > 0)) {
    throw new ApiError(409, 'Patient has related records')
  }
  await patient.deleteOne()
  return { id: patientId }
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
