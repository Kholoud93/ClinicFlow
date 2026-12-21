import { ApiError } from '../../utils/api-error.js'
import { buildMeta, parsePagination } from '../../utils/pagination.js'
import { escapeRegExp, looseNameRegExp } from '../../utils/regexp.js'
import { Appointment } from '../appointments/appointment.model.js'
import { runOnVisit } from '../appointments/appointment.service.js'
import { Doctor } from '../doctors/doctor.model.js'
import { Patient } from '../patients/patient.model.js'
import { APPOINTMENT_STATUS, DEPARTMENT, INVOICE_STATUS } from '../../constants/roles.js'
import { Invoice } from '../invoices/invoice.model.js'
import { assertClinicRecordType } from '../clinics/clinic-type.js'
import { consumeEnrollment } from '../packages/package.service.js'
import { refreshRiskFlagAfterNoteLeft, syncRiskFlagFromRecord } from '../patients/patient.service.js'
import { assertCanReadPatient, scopeFilter } from '../clinical-access/clinical-access.js'
import { Prescription } from '../prescriptions/prescription.model.js'
import { MedicalRecord, PSYCHIATRIC_RECORD_TYPES, RECORD_STATUS, RECORD_TYPE } from './medical-record.model.js'
import { phoneDigits } from '../../utils/phone-digits.js'

async function assertLinks(clinicId, input) {
  await assertClinicRecordType(clinicId, input.type)
  const [patient, doctor] = await Promise.all([
    Patient.findOne({ _id: input.patientId, clinicId }),
    Doctor.findOne({ _id: input.doctorId, clinicId }),
  ])
  if (!patient) throw new ApiError(400, 'Patient does not belong to this clinic')
  if (!doctor) throw new ApiError(400, 'Doctor does not belong to this clinic')
  if (PSYCHIATRIC_RECORD_TYPES.includes(input.type) && doctor.department !== DEPARTMENT.PSYCHIATRY) {
    throw new ApiError(400, 'Psychiatric notes must be written by a psychiatry clinician')
  }
  if (input.type === RECORD_TYPE.THERAPY_SESSION && doctor.department !== DEPARTMENT.THERAPY) {
    throw new ApiError(400, 'Therapy session notes must be written by a therapy clinician')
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

// Every function here takes `ctx`: { clinicId, user, scope }, where scope is
// the caller's clinical access (see clinical-access.js).

function isAuthor(record, ctx) {
  if (record.authorUserId) {
    return record.authorUserId.toString() === ctx.user._id.toString()
  }
  // Notes written before authorship was stored belong to their clinician.
  return Boolean(ctx.scope.doctor) && record.doctorId.toString() === ctx.scope.doctor._id.toString()
}

function present(record, ctx) {
  const author = isAuthor(record, ctx)
  const draft = (record.status || RECORD_STATUS.DRAFT) === RECORD_STATUS.DRAFT
  return {
    // Private notes: the author, and the owner or an admin who oversee the clinic.
    ...record.toSafeObject({ includePrivate: author || Boolean(ctx.scope.all) }),
    permissions: {
      // The owner or an admin can change or remove any note, signed or not.
      canEdit: (draft && author) || Boolean(ctx.scope.all),
      canDelete: (draft && author) || Boolean(ctx.scope.all),
      canSign: draft && author,
      canAddAddendum: !draft && Boolean(ctx.scope.doctor),
    },
  }
}

// The clinician writing a note is always the signed-in user.
function requireClinician(ctx) {
  const doctor = ctx.scope.doctor
  if (!doctor) {
    throw new ApiError(403, 'Only a clinician can write clinical notes')
  }
  if (doctor.status !== 'active') {
    throw new ApiError(403, 'Your clinician profile is not active')
  }
  return doctor
}

async function findReadable(ctx, recordId) {
  const record = await MedicalRecord.findOne({ _id: recordId, clinicId: ctx.clinicId })
  if (!record) {
    throw new ApiError(404, 'Medical record not found')
  }
  assertCanReadPatient(ctx.scope, record.patientId, 'Medical record not found')
  return record
}

/**
 * A session note for a visit may use a package session, as finishing the
 * visit may: both run under the visit's locks, so only one of them uses it.
 */
export async function createRecord(ctx, input) {
  const { clinicId } = ctx
  const doctor = requireClinician(ctx)
  if (input.doctorId && input.doctorId !== doctor._id.toString()) {
    throw new ApiError(403, 'You can only write notes under your own clinician profile')
  }
  input = { ...input, doctorId: doctor._id.toString() }
  // A note goes only on the file of a patient on the clinician's care team.
  // Otherwise writing one would put the patient on the team and open their whole file.
  assertCanReadPatient(ctx.scope, input.patientId, 'Patient not found')
  await assertLinks(clinicId, input)
  if (!input.diagnosis) {
    // A quick follow-up or session note keeps the diagnosis already on file.
    const quick = [RECORD_TYPE.PSYCHIATRIC_FOLLOW_UP, RECORD_TYPE.THERAPY_SESSION].includes(input.type)
    if (!quick) {
      throw new ApiError(400, 'A diagnosis is required')
    }
    const latest = await MedicalRecord.findOne({ clinicId, patientId: input.patientId, diagnosis: { $ne: '' } })
      .sort({ date: -1, createdAt: -1 })
      .select('diagnosis diagnosisCode')
    input = { ...input, diagnosis: latest?.diagnosis ?? '', diagnosisCode: input.diagnosisCode || latest?.diagnosisCode || '' }
  }
  // Only after the checks above, so nobody can hold a visit's locks they may not write on.
  if (input.type === RECORD_TYPE.THERAPY_SESSION && input.appointmentId) {
    return runOnVisit(clinicId, input.appointmentId, () => createRecordNow(ctx, input))
  }
  return createRecordNow(ctx, input)
}

async function createRecordNow(ctx, input) {
  const { clinicId } = ctx
  const therapy = input.type === RECORD_TYPE.THERAPY_SESSION
  let packageId = therapy ? input.patientPackageId || null : null
  let alreadyDrawn = false
  if (therapy && input.appointmentId) {
    const appointment = await Appointment.findOne({
      _id: input.appointmentId,
      clinicId,
      patientId: input.patientId,
    })
    if (appointment?.patientPackageId) {
      packageId = appointment.patientPackageId.toString()
      alreadyDrawn = true
    } else if (appointment?.payer === 'contract') {
      // The contract pays for this visit: keep the patient's own package sessions.
      packageId = null
    } else if (appointment && packageId) {
      // A visit already billed (paid another way) or that didn't happen never uses a package session.
      const offBooks = [APPOINTMENT_STATUS.CANCELLED, APPOINTMENT_STATUS.NO_SHOW].includes(appointment.status)
        || (await Invoice.exists({ clinicId, appointmentId: appointment._id, status: { $ne: INVOICE_STATUS.VOID } }))
      if (offBooks) packageId = null
    }
  }
  const record = await MedicalRecord.create({
    clinicId,
    patientId: input.patientId,
    doctorId: input.doctorId,
    appointmentId: input.appointmentId || null,
    type: input.type,
    date: input.date,
    reason: input.reason || '',
    complaintInformant: input.complaintInformant || '',
    historyOfPresentIllness: input.historyOfPresentIllness || '',
    organicHistory: input.organicHistory || {},
    differentialDiagnosis: input.differentialDiagnosis || '',
    mentalStatus: input.mentalStatus || {},
    risk: input.risk || {},
    session: input.session || {},
    patientPackageId: packageId,
    diagnosis: input.diagnosis,
    diagnosisCode: input.diagnosisCode || '',
    notes: input.notes || '',
    privateNotes: therapy ? input.privateNotes || '' : '',
    treatment: input.treatment || '',
    authorUserId: ctx.user._id,
    status: RECORD_STATUS.DRAFT,
    bloodPressure: input.bloodPressure || '',
    heartRate: input.heartRate ?? null,
    temperature: input.temperature ?? null,
  })
  if (packageId && !alreadyDrawn) {
    try {
      await consumeEnrollment(clinicId, packageId, input.patientId, DEPARTMENT.THERAPY)
      if (input.appointmentId) {
        await Appointment.updateOne({ _id: input.appointmentId, clinicId }, { patientPackageId: packageId })
      }
    } catch (error) {
      await MedicalRecord.deleteOne({ _id: record._id, clinicId })
      throw error
    }
  }
  // Writing a note puts the patient on this clinician's care team.
  ctx.scope.patientIds?.add(record.patientId.toString())
  if (record.type !== RECORD_TYPE.GENERAL) {
    await syncRiskFlagFromRecord(ctx.clinicId, record, ctx.user)
  }
  return present(record, ctx)
}

export async function listRecords(ctx, query) {
  const { page, limit, skip } = parsePagination(query)
  const filter = { clinicId: ctx.clinicId }
  if (query.patientId) filter.patientId = query.patientId
  if (query.doctorId) filter.doctorId = query.doctorId
  if (query.type) filter.type = query.type
  if (query.status) filter.status = query.status

  if (!scopeFilter(ctx.scope, filter)) {
    return { items: [], meta: buildMeta({ page, limit, total: 0 }) }
  }
  // Search by the patient: every word in their name, or their phone or file number.
  const search = String(query.search ?? '').trim()
  if (search) {
    // Ids only, so even a one-letter search over a very large clinic keeps every match.
    const patients = await Patient.find(patientSearch(ctx.clinicId, search)).select('_id').limit(200000).lean()
    filter.$and = [{ patientId: { $in: patients.map((item) => item._id) } }]
  }

  const [items, total] = await Promise.all([
    MedicalRecord.find(filter).sort({ date: -1, createdAt: -1 }).skip(skip).limit(limit),
    MedicalRecord.countDocuments(filter),
  ])
  // Each note carries its patient's name, so a page of notes needs no patient list.
  const names = await Patient.find({ _id: { $in: [...new Set(items.map((item) => item.patientId.toString()))] } }).select('firstName lastName').lean()
  const nameOf = new Map(names.map((item) => [item._id.toString(), `${item.firstName} ${item.lastName}`.trim()]))

  return {
    items: items.map((item) => ({ ...present(item, ctx), patientName: nameOf.get(item.patientId.toString()) ?? '' })),
    meta: buildMeta({ page, limit, total }),
  }
}

function patientSearch(clinicId, search) {
  const words = search.split(/\s+/).filter(Boolean).slice(0, 5)
  const digits = phoneDigits(search)
  const byName = { $and: words.map((word) => ({ $or: [{ firstName: looseNameRegExp(word) }, { lastName: looseNameRegExp(word) }] })) }
  const or = [byName]
  if (digits.length >= 4) or.push({ phoneDigits: new RegExp(escapeRegExp(digits)) })
  if (digits && digits === search.replace(/^#/, '')) or.push({ fileNumber: Number(digits) })
  return { clinicId, $or: or }
}

export async function getRecord(ctx, recordId) {
  const record = await findReadable(ctx, recordId)
  return present(record, ctx)
}

export async function updateRecord(ctx, recordId, input) {
  const record = await findReadable(ctx, recordId)
  const oversight = Boolean(ctx.scope.all)
  const author = isAuthor(record, ctx)
  if (!author && !oversight) {
    throw new ApiError(403, 'Only the clinician who wrote this note can edit it')
  }
  if (record.status === RECORD_STATUS.SIGNED && !oversight) {
    throw new ApiError(409, 'Signed notes cannot be edited. Add an addendum instead.')
  }
  if (input.doctorId && input.doctorId !== record.doctorId.toString()) {
    throw new ApiError(403, 'A note cannot be moved to another clinician')
  }

  if (input.patientId && input.patientId !== record.patientId.toString()) {
    assertCanReadPatient(ctx.scope, input.patientId, 'Patient not found')
  }
  // A note that drew a package session stays with that patient and visit.
  const movesVisit = input.appointmentId !== undefined && String(input.appointmentId ?? '') !== String(record.appointmentId ?? '')
  if (record.patientPackageId && ((input.patientId && input.patientId !== record.patientId.toString()) || movesVisit)) {
    throw new ApiError(409, 'This note used a package session')
  }
  const next = {
    patientId: input.patientId || record.patientId.toString(),
    doctorId: record.doctorId.toString(),
    appointmentId: input.appointmentId !== undefined ? input.appointmentId : record.appointmentId?.toString(),
    type: input.type || record.type,
  }
  await assertLinks(ctx.clinicId, next)
  const previousPatientId = record.patientId.toString()
  const { mentalStatus, organicHistory, risk, session, doctorId, patientPackageId, ...rest } = input
  if (next.type !== RECORD_TYPE.THERAPY_SESSION) {
    // Private notes only belong on a therapy session: never drop ones already written.
    if (record.privateNotes) throw new ApiError(409, 'This session has private notes; it stays a therapy session')
    rest.privateNotes = ''
  }
  Object.assign(record, rest)
  if (mentalStatus) record.mentalStatus = { ...record.toSafeObject().mentalStatus, ...mentalStatus }
  if (organicHistory) record.organicHistory = { ...record.toSafeObject().organicHistory, ...organicHistory }
  if (risk) record.risk = { ...record.toSafeObject().risk, ...risk }
  if (session) record.session = { ...record.toSafeObject().session, ...session }
  // An older note without a stored author keeps its clinician: an owner's edit doesn't take it over.
  if (!record.authorUserId && author) record.authorUserId = ctx.user._id
  await record.save()
  ctx.scope.patientIds?.add(record.patientId.toString())
  // A note moved to another patient takes its risk with it.
  const movedFrom = previousPatientId !== record.patientId.toString() ? previousPatientId : null
  if (movedFrom) await refreshRiskFlagAfterNoteLeft(ctx.clinicId, movedFrom, record._id, ctx.user)
  if (record.type !== RECORD_TYPE.GENERAL && (risk || input.date || movedFrom)) {
    await syncRiskFlagFromRecord(ctx.clinicId, record, ctx.user)
  } else if (record.type === RECORD_TYPE.GENERAL) {
    // Now a general note: it no longer sets the flag.
    await refreshRiskFlagAfterNoteLeft(ctx.clinicId, record.patientId, record._id, ctx.user)
  }
  return present(record, ctx)
}

export async function deleteRecord(ctx, recordId) {
  const record = await findReadable(ctx, recordId)
  const oversight = Boolean(ctx.scope.all)
  if (!isAuthor(record, ctx) && !oversight) {
    throw new ApiError(403, 'Only the clinician who wrote this note can delete it')
  }
  if (record.status === RECORD_STATUS.SIGNED && !oversight) {
    throw new ApiError(409, 'Signed notes cannot be deleted')
  }
  if (record.patientPackageId) {
    throw new ApiError(409, 'This note used a package session')
  }
  const prescriptions = await Prescription.countDocuments({ clinicId: ctx.clinicId, recordId: record._id })
  if (prescriptions > 0 && !oversight) {
    throw new ApiError(409, 'This note has a prescription')
  }
  // The owner or an admin removing a note keeps its prescriptions, no longer tied to it.
  if (prescriptions > 0) await Prescription.updateMany({ clinicId: ctx.clinicId, recordId: record._id }, { $set: { recordId: null } })
  const patientId = record.patientId.toString()
  await record.deleteOne()
  await refreshRiskFlagAfterNoteLeft(ctx.clinicId, patientId, record._id, ctx.user)
  return { id: recordId, patientId }
}

// Signing locks the note. After this it can only gain addenda.
export async function signRecord(ctx, recordId) {
  const record = await findReadable(ctx, recordId)
  if (!isAuthor(record, ctx)) {
    throw new ApiError(403, 'Only the clinician who wrote this note can sign it')
  }
  if (record.status === RECORD_STATUS.SIGNED) {
    throw new ApiError(409, 'This note is already signed')
  }
  record.status = RECORD_STATUS.SIGNED
  record.signedAt = new Date()
  record.signedByUserId = ctx.user._id
  if (!record.authorUserId) record.authorUserId = ctx.user._id
  await record.save()
  return present(record, ctx)
}

export async function addAddendum(ctx, recordId, { text }) {
  const record = await findReadable(ctx, recordId)
  requireClinician(ctx)
  if (record.status !== RECORD_STATUS.SIGNED) {
    throw new ApiError(409, 'Edit the draft directly; addenda are for signed notes')
  }
  record.addenda.push({ text, authorUserId: ctx.user._id, authorName: ctx.user.fullName })
  await record.save()
  return present(record, ctx)
}
