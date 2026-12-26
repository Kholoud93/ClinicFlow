import { APPOINTMENT_STATUS } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { escapeRegExp, looseNameRegExp } from '../../utils/regexp.js'
import { buildMeta, parsePagination } from '../../utils/pagination.js'
import { Appointment } from '../appointments/appointment.model.js'
import { Clinic } from '../clinics/clinic.model.js'
import { Contract } from '../contracts/contract.model.js'
import { Doctor } from '../doctors/doctor.model.js'
import { Invoice } from '../invoices/invoice.model.js'
import { Notification } from '../notifications/notification.model.js'
import { Payment } from '../payments/payment.model.js'
import { MeasureRequest, MeasureResponse } from '../measures/measure.model.js'
import { MedicalRecord } from '../medical-records/medical-record.model.js'
import { PatientPackage } from '../packages/package.model.js'
import { PatientFile } from '../patient-files/patient-file.model.js'
import { Examination } from '../examinations/examination.model.js'
import { Screening } from '../screenings/screening.model.js'
import { CreditEntry } from '../payments/credit.model.js'
import { Prescription } from '../prescriptions/prescription.model.js'
import { ClinicalPhoto, DentalTooth, GrowthMeasurement, ToolEntry } from '../specialty-tools/specialty-tools.model.js'
import { TreatmentPlan } from '../treatment-plans/treatment-plan.model.js'
import { nameWords, normalizeImportRow } from './patient-import.js'
import { Patient, RISK_FLAG_LEVELS } from './patient.model.js'
import { phoneDigits } from '../../utils/phone-digits.js'
import { clinicNow, clinicToday } from '../../utils/clinic-time.js'
import { stillUpcoming } from '../appointments/open-until.js'
import { combineDateTime } from '../../utils/hours.js'

function digits(value) {
  return phoneDigits(value)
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

/**
 * Starts the clinic's file-number counter the first time it is needed,
 * numbering the patients it already has in the order they were added.
 */
async function ensurePatientCounter(clinicId) {
  const clinic = await Clinic.findById(clinicId).select('patientCounter')
  if (!clinic || typeof clinic.patientCounter === 'number') return
  const unnumbered = await Patient.find({ clinicId, fileNumber: null }).sort({ createdAt: 1, _id: 1 }).select('_id')
  const claimed = await Clinic.updateOne(
    { _id: clinicId, patientCounter: { $exists: false } },
    { $set: { patientCounter: unnumbered.length } },
  )
  if (claimed.modifiedCount && unnumbered.length) {
    await Patient.bulkWrite(
      unnumbered.map((item, index) => ({
        updateOne: { filter: { _id: item._id, fileNumber: null }, update: { $set: { fileNumber: index + 1 } } },
      })),
    )
  }
}

/** Reserves `count` new file numbers and returns the first. */
export async function nextFileNumbers(clinicId, count = 1) {
  await ensurePatientCounter(clinicId)
  const clinic = await Clinic.findByIdAndUpdate(clinicId, { $inc: { patientCounter: count } }, { new: true }).select('patientCounter')
  return clinic.patientCounter - count + 1
}

async function assertDoctor(clinicId, doctorId) {
  if (doctorId && !(await Doctor.exists({ _id: doctorId, clinicId }))) {
    throw new ApiError(400, 'Clinician does not belong to this clinic')
  }
}

async function referringPatientId(clinicId, source, patientId, selfId) {
  if (source !== 'friend' || !patientId) return null
  if (!mongoose.Types.ObjectId.isValid(patientId) || (selfId && String(patientId) === String(selfId))) {
    throw new ApiError(400, 'Referring patient does not belong to this clinic')
  }
  if (!(await Patient.exists({ _id: patientId, clinicId }))) {
    throw new ApiError(400, 'Referring patient does not belong to this clinic')
  }
  return patientId
}

const cleanTags = (tags) => [...new Set((tags || []).map((tag) => tag.trim()).filter(Boolean))]

/** The clinic contract a patient is linked to, or null for a cash patient. */
async function patientContract(clinicId, contractId) {
  if (!contractId) return null
  const contract = await Contract.findOne({ _id: contractId, clinicId })
  if (!contract) throw new ApiError(400, 'Contract does not belong to this clinic')
  return contract
}

const SAME_PERSON = 'A patient with this name and phone already exists in this clinic'

// Relatives often share one phone, so a file is a duplicate only when the name matches too.
async function assertNewPerson(clinicId, phoneDigits, firstName, lastName, exceptId = null) {
  const key = nameWords(`${firstName} ${lastName}`).join(' ')
  const filter = { clinicId, phoneDigits, deletedAt: null, ...(exceptId ? { _id: { $ne: exceptId } } : {}) }
  const samePhone = await Patient.find(filter, 'firstName lastName').lean()
  if (samePhone.some((item) => nameWords(`${item.firstName} ${item.lastName}`).join(' ') === key)) {
    throw new ApiError(409, SAME_PERSON)
  }
}

export async function createPatient(clinicId, input, view = {}, createdBy = null) {
  const phoneDigits = digits(input.phone)
  await assertNewPerson(clinicId, phoneDigits, input.firstName, input.lastName)
  await assertDoctor(clinicId, input.primaryDoctorId)
  await assertDoctor(clinicId, input.primaryTherapistId)
  const contract = await patientContract(clinicId, input.contractId)

  const patient = await Patient.create({
    clinicId,
    createdBy,
    fileNumber: await nextFileNumbers(clinicId),
    title: input.title || '',
    secondPhone: input.secondPhone || '',
    nationality: input.nationality || '',
    maritalStatus: input.maritalStatus || '',
    occupation: input.occupation || '',
    allergies: input.allergies || '',
    primaryDoctorId: input.primaryDoctorId || null,
    primaryTherapistId: input.primaryTherapistId || null,
    tags: cleanTags(input.tags),
    insuranceCompany: contract?.name ?? (input.insuranceCompany || ''),
    contractId: contract?._id ?? null,
    insuranceNumber: input.insuranceNumber || '',
    referralDetails: input.referralDetails || '',
    referredByPatientId: await referringPatientId(clinicId, input.referralSource || '', input.referredByPatientId, null),
    firstName: input.firstName,
    lastName: input.lastName,
    email: input.email || '',
    phone: input.phone,
    phoneDigits,
    dateOfBirth: input.dateOfBirth,
    gender: input.gender,
    status: input.status || 'active',
    notes: view.hideNotes ? '' : input.notes || '',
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
 * fix the file first. A patient already in this clinic (or earlier in the
 * file) with the same phone and name is skipped, never merged; someone else
 * sharing that phone, like a relative, is a patient of their own.
 */
const nameKey = (value) =>
  String(value ?? '')
    .toLowerCase()
    .replace(/^(dr|psy|prof|د|أ)\.?\s+/i, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/[^\p{L}]/gu, '')

// "Mohammed" and "Mohamed" are one name.
const looseKey = (value) => nameKey(value).replace(/(\p{L})\1+/gu, '$1')

/**
 * Finds the clinician a spreadsheet names ("Dr Mohamed Hamza", "Psy Aya"), or null.
 * `accountNames` (doctor id -> the name on their login) also counts, so a clinician
 * entered in Arabic is found by the English name another system knew them by.
 */
export function matchDoctorByName(doctors, name, accountNames = new Map()) {
  const key = nameKey(name)
  if (!key) return null
  const full = doctors.find((doctor) => nameKey(`${doctor.firstName} ${doctor.lastName}`) === key)
  if (full) return full
  // A first name alone counts only when it points to one clinician.
  const byFirst = doctors.filter((doctor) => nameKey(doctor.firstName) === key)
  if (byFirst.length === 1) return byFirst[0]
  const loose = looseKey(name)
  const byAccount = doctors.filter((doctor) => {
    const account = accountNames.get(doctor._id.toString())
    return looseKey(`${doctor.firstName} ${doctor.lastName}`) === loose || (account && looseKey(account) === loose)
  })
  return byAccount.length === 1 ? byAccount[0] : null
}

export async function importPatients(clinicId, rows, { dryRun = false } = {}) {
  const today = new Date().toISOString().slice(0, 10)
  const parsed = rows.map((row) => ({ line: row.line, ...normalizeImportRow(row, today) }))
  const phoneDigits = parsed.map((item) => item.value.phoneDigits).filter(Boolean)
  const fileNumbers = parsed.map((item) => item.value.fileNumber).filter(Boolean)
  const [existingPatients, numbered, doctors] = await Promise.all([
    Patient.find({ clinicId, phoneDigits: { $in: phoneDigits }, deletedAt: null }, 'phoneDigits firstName lastName').lean(),
    Patient.find({ clinicId, fileNumber: { $in: fileNumbers } }, 'fileNumber').lean(),
    Doctor.find({ clinicId }).select('firstName lastName'),
  ])
  // A patient is the same one when both the phone and the name match: family members
  // often share one phone, and each of them is a patient of their own.
  const personKey = (item) => `${item.phoneDigits}|${nameWords(`${item.firstName} ${item.lastName}`).join(' ')}`
  const existing = new Set(existingPatients.map(personKey))
  // A file number already used here is not reused: the patient gets a new one.
  const takenNumbers = new Set(numbered.map((item) => item.fileNumber))
  for (const item of parsed) {
    const { value, warnings } = item
    if (value.fileNumber && takenNumbers.has(value.fileNumber)) {
      value.fileNumber = null
      warnings.push('fileNumberTaken')
    }
    if (value.fileNumber) takenNumbers.add(value.fileNumber)
    const doctor = value.doctorName ? matchDoctorByName(doctors, value.doctorName) : null
    if (value.doctorName && !doctor) warnings.push('doctor')
    value.primaryDoctorId = doctor?._id ?? null
    delete value.doctorName
  }

  const seen = new Set()
  const results = parsed.map(({ line, value, errors, warnings }) => {
    let status = 'ready'
    let duplicateOf = ''
    if (errors.length > 0) {
      status = 'invalid'
    } else if (existing.has(personKey(value))) {
      status = 'duplicate'
      duplicateOf = 'existing'
    } else if (seen.has(personKey(value))) {
      status = 'duplicate'
      duplicateOf = 'file'
    }
    if (value.phoneDigits) seen.add(personKey(value))
    return { line, status, duplicateOf, errors, warnings, value }
  })

  const ready = results.filter((item) => item.status === 'ready')
  if (!dryRun && ready.length > 0) {
    // Numbers brought from the old system are kept; new numbers start after the highest of them.
    await ensurePatientCounter(clinicId)
    const highest = Math.max(0, ...ready.map(({ value }) => value.fileNumber ?? 0))
    if (highest) await Clinic.updateOne({ _id: clinicId }, { $max: { patientCounter: highest } })
    const unnumbered = ready.filter(({ value }) => !value.fileNumber).length
    let next = unnumbered ? await nextFileNumbers(clinicId, unnumbered) : 0
    await Patient.insertMany(
      ready.map(({ value }) => ({ ...value, clinicId, fileNumber: value.fileNumber ?? next++ })),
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

export async function listPatients(clinicId, query, view = {}, onlyIds = null) {
  const { page, limit, skip } = parsePagination(query)
  const filter = { clinicId }
  if (onlyIds) filter._id = { $in: onlyIds }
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
      { firstName: looseNameRegExp(query.search.trim()) },
      { lastName: looseNameRegExp(query.search.trim()) },
      { email: new RegExp(search, 'i') },
      { phone: new RegExp(search, 'i') },
      ...(searchDigits ? [{ phoneDigits: searchDigits }] : []),
      ...(/^\d+$/.test(query.search.trim()) ? [{ fileNumber: Number(query.search.trim()) }] : []),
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

  if (input.phone || input.firstName !== undefined || input.lastName !== undefined) {
    await assertNewPerson(
      clinicId,
      input.phone ? digits(input.phone) : patient.phoneDigits,
      input.firstName ?? patient.firstName,
      input.lastName ?? patient.lastName,
      patient._id,
    )
  }
  if (input.phone) {
    const phoneDigits = digits(input.phone)
    patient.phone = input.phone
    patient.phoneDigits = phoneDigits
  }

  if (input.firstName !== undefined) patient.firstName = input.firstName
  if (input.lastName !== undefined) patient.lastName = input.lastName
  if (input.email !== undefined) patient.email = input.email
  if (input.dateOfBirth !== undefined) patient.dateOfBirth = input.dateOfBirth
  if (input.gender !== undefined) patient.gender = input.gender
  if (input.status !== undefined) patient.status = input.status
  if (input.notes !== undefined && !view.hideNotes) patient.notes = input.notes
  if (input.address !== undefined) patient.address = input.address
  if (input.nationalId !== undefined) patient.nationalId = input.nationalId
  if (input.emergencyContact !== undefined) patient.emergencyContact = contactFrom(input.emergencyContact)
  if (input.referralSource !== undefined) patient.referralSource = input.referralSource
  if (input.referralSource !== undefined || input.referredByPatientId !== undefined) {
    const source = input.referralSource !== undefined ? input.referralSource : patient.referralSource
    const chosen = input.referredByPatientId !== undefined ? input.referredByPatientId : patient.referredByPatientId
    patient.referredByPatientId = await referringPatientId(clinicId, source, chosen, patient._id)
  }
  if (input.primaryDoctorId !== undefined) {
    await assertDoctor(clinicId, input.primaryDoctorId)
    patient.primaryDoctorId = input.primaryDoctorId || null
  }
  if (input.primaryTherapistId !== undefined) {
    await assertDoctor(clinicId, input.primaryTherapistId)
    patient.primaryTherapistId = input.primaryTherapistId || null
  }
  if (input.tags !== undefined) patient.tags = cleanTags(input.tags)
  if (input.contractId !== undefined) {
    const contract = await patientContract(clinicId, input.contractId)
    patient.contractId = contract?._id ?? null
    // The contract's name is the insurer shown on the file and in exports.
    if (contract) input.insuranceCompany = contract.name
  }
  for (const field of ['title', 'secondPhone', 'nationality', 'maritalStatus', 'occupation', 'allergies', 'insuranceCompany', 'insuranceNumber', 'referralDetails']) {
    if (input[field] !== undefined) patient[field] = input[field]
  }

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

// The owner sets or clears the patient's standing discount.
export async function setSpecialDiscount(clinicId, patientId, user, input, view = {}) {
  const patient = await findPatient(clinicId, patientId)
  patient.specialDiscount = input.kind
    ? {
        kind: input.kind,
        type: input.type,
        value: input.value,
        note: input.note || '',
        updatedAt: new Date(),
        updatedByName: user.fullName,
      }
    : { kind: '', type: 'percent', value: 0, note: '', updatedAt: new Date(), updatedByName: user.fullName }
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
 * A note that set the patient's flag moved to another patient or was deleted:
 * the flag follows the patient's latest remaining note, or clears if none is left.
 * A flag set by hand or by a questionnaire stays.
 */
export async function refreshRiskFlagAfterNoteLeft(clinicId, patientId, recordId, user) {
  const patient = await Patient.findOne({ _id: patientId, clinicId })
  if (!patient || String(patient.riskFlag?.sourceRecordId ?? '') !== String(recordId)) {
    return
  }
  const latest = await MedicalRecord.findOne({ clinicId, patientId, type: { $ne: 'general' }, _id: { $ne: recordId } }).sort({ date: -1, createdAt: -1 })
  if (latest) {
    patient.riskFlag = {
      level: highestRisk(latest.risk),
      note: latest.risk?.notes || '',
      source: 'note',
      sourceRecordId: latest._id,
      sourceDate: latest.date,
      updatedAt: new Date(),
      updatedByName: user.fullName,
    }
  } else {
    patient.riskFlag = { level: 'none', note: '', source: '', sourceRecordId: null, sourceDate: '', updatedAt: new Date(), updatedByName: user.fullName }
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

/**
 * Deletes a patient file. One with no history simply goes. One with history is
 * refused unless the clinic owner or an admin chooses what happens to it:
 * 'all' deletes the file with everything recorded for it (visits, records,
 * files, invoices and their payments...); 'archive' takes it off every list,
 * cancels its coming visits and keeps the rest so old visits and invoices
 * still show the name.
 */
export async function deletePatient(clinicId, patientId, { force = false, mode } = {}) {
  const patient = await Patient.findOne({ _id: patientId, clinicId, deletedAt: null })
  if (!patient) {
    throw new ApiError(404, 'Patient not found')
  }
  const filter = { clinicId, patientId }
  const history = [
    Appointment, MedicalRecord, Invoice, Prescription, TreatmentPlan, PatientPackage, CreditEntry, PatientFile,
    Examination, Screening,
    // Clinical data kept outside the record: questionnaires and specialty tools.
    MeasureResponse, DentalTooth, ClinicalPhoto, GrowthMeasurement, ToolEntry,
  ]
  const counts = await Promise.all(history.map((model) => model.countDocuments(filter)))
  const hasHistory = counts.some((count) => count > 0)

  if (hasHistory && !(force && (mode === 'all' || mode === 'archive'))) {
    throw new ApiError(409, 'Patient has related records')
  }

  if (hasHistory && mode === 'archive') {
    // The visits still to come, by the clinic's clock (visit times are clinic-local): a
    // timed one not started yet, an arrival-order one while its day is still open.
    const clinic = await Clinic.findById(clinicId).select('timezone')
    const now = clinicNow(clinic?.timezone)
    const open = await Appointment.find({ ...filter, startAt: { $gte: combineDateTime(clinicToday(clinic?.timezone), '00:00') }, status: { $in: [APPOINTMENT_STATUS.PENDING, APPOINTMENT_STATUS.CONFIRMED] } })
      .select('_id doctorId date byArrival startAt endAt')
    const upcoming = await stillUpcoming(clinicId, open, now)
    if (upcoming.length) {
      await Appointment.updateMany(
        { ...filter, _id: { $in: upcoming.map((item) => item._id) }, status: { $in: [APPOINTMENT_STATUS.PENDING, APPOINTMENT_STATUS.CONFIRMED] } },
        { $set: { status: APPOINTMENT_STATUS.CANCELLED } },
      )
    }
    await MeasureRequest.deleteMany(filter)
    patient.deletedAt = new Date()
    patient.status = 'inactive'
    await patient.save()
    return { id: patientId, archived: true }
  }

  if (hasHistory) {
    const invoiceIds = await Invoice.find(filter).distinct('_id')
    await Payment.deleteMany({ clinicId, invoiceId: { $in: invoiceIds } })
    await Promise.all([...history, Notification].map((model) => model.deleteMany(filter)))
  }
  // Questionnaire links hold nothing yet (no answers, checked above): they go with the patient.
  await MeasureRequest.deleteMany(filter)
  await patient.deleteOne()
  return { id: patientId }
}

// Arabic names are typed many ways: ignore case, diacritics and alef/yaa/taa marbuta forms.
function sameName(a, b) {
  const plain = (value) => String(value ?? '')
    .toLowerCase()
    .replace(/[\u064B-\u0652\u0640]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/\s+/g, ' ')
    .trim()
  return plain(a) !== '' && plain(a) === plain(b)
}

/**
 * The patient for an online booking. Anyone can type any phone number, so a
 * booking joins an existing file only when the first name matches too;
 * otherwise it gets a new file, marked for the desk to check and merge.
 */
export async function findOrCreateOnlinePatient(clinicId, input) {
  const phoneDigits = digits(input.phone)
  const samePhone = await Patient.find({ clinicId, phoneDigits, deletedAt: null })
  const fullKey = nameWords(`${input.firstName} ${input.lastName ?? ''}`).join(' ')
  const byFullName = samePhone.filter((item) => nameWords(`${item.firstName} ${item.lastName}`).join(' ') === fullKey)
  const byFirstName = samePhone.filter((item) => sameName(item.firstName, input.firstName))
  const matches = byFullName.length ? byFullName : byFirstName
  if (matches.length === 1) {
    // A file with no nationality yet takes the one the booking gave.
    if (input.nationality && !matches[0].nationality) {
      matches[0].nationality = input.nationality
      await matches[0].save()
    }
    return matches[0]
  }

  const patient = await Patient.create({
    fileNumber: await nextFileNumbers(clinicId),
    clinicId,
    firstName: input.firstName,
    lastName: input.lastName,
    email: input.email || '',
    phone: input.phone,
    phoneDigits,
    dateOfBirth: input.dateOfBirth,
    gender: input.gender,
    nationality: input.nationality || '',
    status: 'active',
    notes: samePhone.length ? 'حجز أونلاين: رقم الهاتف مسجَّل لمريض آخر باسم مختلف. راجِع الملفين وادمجهما إن كانا للشخص نفسه.' : '',
  })
  // Lets the booking remove this file again if the visit itself is refused.
  patient.$locals.justCreated = true
  return patient
}
