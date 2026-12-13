import { ApiError } from '../../utils/api-error.js'
import { OVERSIGHT_ROLES, canReadPatient } from '../clinical-access/clinical-access.js'
import { findClinicianForUser } from '../doctors/doctor.service.js'
import { runImport } from '../medical-records/record-import.service.js'
import { Patient } from '../patients/patient.model.js'
import { Examination } from './examination.model.js'

/** Keeps what was written: answers with a value, sections with text or answers. */
export function cleanSections(sections = []) {
  return sections
    .map((section) => ({
      title: section.title.trim(),
      text: (section.text ?? '').trim(),
      fields: (section.fields ?? []).map((field) => ({ label: field.label.trim(), value: (field.value ?? '').trim() })).filter((field) => field.value),
    }))
    .filter((section) => section.text || section.fields.length)
}

function requireContent(sections) {
  if (!sections.length) throw new ApiError(400, 'Write something in the examination')
  return sections
}

async function readablePatient(ctx, patientId) {
  const patient = canReadPatient(ctx.scope, patientId) ? await Patient.findOne({ _id: patientId, clinicId: ctx.clinicId }).select('_id') : null
  if (!patient) throw new ApiError(404, 'Patient not found')
  return patient
}

export async function listExaminations(ctx, patientId) {
  await readablePatient(ctx, patientId)
  const items = await Examination.find({ clinicId: ctx.clinicId, patientId }).sort({ date: -1, writtenAt: -1, createdAt: -1 }).limit(1000)
  return items.map((item) => item.toSafeObject())
}

export async function createExamination(ctx, input) {
  const patient = await readablePatient(ctx, input.patientId)
  const doctor = await findClinicianForUser(ctx.clinicId, ctx.user)
  if (!doctor && !OVERSIGHT_ROLES.includes(ctx.role)) throw new ApiError(403, 'Only clinicians can write examinations')
  const item = await Examination.create({
    clinicId: ctx.clinicId,
    patientId: patient._id,
    doctorId: doctor?._id ?? null,
    authorUserId: ctx.user._id,
    authorName: ctx.user.fullName ?? '',
    date: input.date,
    sections: requireContent(cleanSections(input.sections)),
  })
  return item.toSafeObject()
}

/** The clinician who wrote it, or the owner or admin. */
async function editable(ctx, examinationId) {
  const item = await Examination.findOne({ _id: examinationId, clinicId: ctx.clinicId })
  if (!item || !canReadPatient(ctx.scope, item.patientId)) throw new ApiError(404, 'Examination not found')
  if (OVERSIGHT_ROLES.includes(ctx.role)) return item
  const doctor = await findClinicianForUser(ctx.clinicId, ctx.user)
  const mine = (doctor && item.doctorId?.equals(doctor._id)) || item.authorUserId?.equals(ctx.user._id)
  if (!mine) throw new ApiError(403, 'Only the clinician who wrote it can change it')
  return item
}

export async function updateExamination(ctx, examinationId, input) {
  const item = await editable(ctx, examinationId)
  item.date = input.date
  item.sections = requireContent(cleanSections(input.sections))
  await item.save()
  return item.toSafeObject()
}

export async function removeExamination(ctx, examinationId) {
  const item = await editable(ctx, examinationId)
  await item.deleteOne()
  return item.toSafeObject()
}

const examKey = (patientId, date, sections) => `${patientId}|${date}|${JSON.stringify(sections)}`

/**
 * Examinations from another system (a Dentolize backup's clinicalTests), matched
 * to patients and clinicians like imported notes. One already brought in (the
 * same old id, or the same patient, day and answers) is never added twice.
 */
export function importExaminations(req, input) {
  return runImport(req, input, {
    content: (row) => cleanSections(row.sections),
    isEmpty: (item) => item.content.length === 0,
    async existingKeys(clinicId, patientIds) {
      const sourceIds = input.rows.map((row) => row.sourceId).filter(Boolean)
      const existing = await Examination.find({ clinicId, $or: [{ sourceId: { $in: sourceIds } }, { patientId: { $in: patientIds } }] }).select('patientId date sections sourceId')
      return existing.flatMap((item) => [
        examKey(item.patientId.toString(), item.date, cleanSections(item.toSafeObject().sections)),
        ...(item.sourceId ? [`source|${item.sourceId}`] : []),
      ])
    },
    key: (item) => (item.sourceId ? `source|${item.sourceId}` : examKey(item.patient._id.toString(), item.date, item.content)),
    insert: (clinicId, ready) =>
      Examination.insertMany(
        ready.map((item) => ({
          clinicId,
          patientId: item.patient._id,
          doctorId: item.doctor._id,
          authorUserId: item.doctor.userId ?? null,
          authorName: `${item.doctor.firstName} ${item.doctor.lastName}`.trim(),
          date: item.date,
          sections: item.content,
          sourceId: item.sourceId || undefined,
          writtenAt: item.createdAt ?? null,
        })),
        { ordered: true },
      ),
  })
}
