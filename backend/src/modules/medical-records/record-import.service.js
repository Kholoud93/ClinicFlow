import { DEPARTMENT } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { OVERSIGHT_ROLES, canReadPatient, clinicalScope } from '../clinical-access/clinical-access.js'
import { findClinicianForUser } from '../doctors/doctor.service.js'
import { Doctor } from '../doctors/doctor.model.js'
import { latinDigits, nameWords, normalizeDate, normalizeFileNumber, normalizePhone } from '../patients/patient-import.js'
import { matchDoctorByName } from '../patients/patient.service.js'
import { User } from '../users/user.model.js'
import { Patient } from '../patients/patient.model.js'
import { MedicalRecord, RECORD_STATUS, RECORD_TYPE } from './medical-record.model.js'
import { phoneDigits } from '../../utils/phone-digits.js'

export const MAX_RECORD_IMPORT_ROWS = 300
export const MAX_RECORD_TEXT = 20_000

const TYPE_FOR_DEPARTMENT = {
  [DEPARTMENT.PSYCHIATRY]: RECORD_TYPE.PSYCHIATRIC_FOLLOW_UP,
  [DEPARTMENT.THERAPY]: RECORD_TYPE.THERAPY_SESSION,
}

/** "05/12/2026 12:02:49" -> a Date at that clinic time (stored in the UTC fields, like appointments). */
function parseTimestamp(value) {
  const match = latinDigits(value).trim().match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})(?:[ T](\d{1,2}):(\d{2})(?::(\d{2}))?)?$/)
  if (!match) return null
  const [, day, month, year, hour = 0, minute = 0, second = 0] = match.map((part) => (part === undefined ? undefined : Number(part)))
  const date = new Date(Date.UTC(year, month - 1, day, hour, minute, second))
  return Number.isNaN(date.getTime()) ? null : date
}

const noteKey = (patientId, date, text) => `${patientId}|${date}|${text.replace(/\s+/g, ' ').trim()}`

/**
 * Brings clinical notes from another system (e.g. a Dentolize "medical
 * records" export) into patients' files. Each row is matched to a patient by
 * file number, then by phone, and to a clinician by the author's name (or the
 * mapping chosen on screen). Notes are saved signed, dated as in the old
 * system, and a note already imported is never added twice.
 */
export function importRecords(req, input) {
  return runImport(req, input, {
    content: (row) => latinDigits(row.text ?? '').trim().slice(0, MAX_RECORD_TEXT),
    isEmpty: (item) => !item.content,
    async existingKeys(clinicId, patientIds) {
      const existing = await MedicalRecord.find({ clinicId, patientId: { $in: patientIds } }).select('patientId date notes')
      return existing.map((item) => noteKey(item.patientId.toString(), item.date, item.notes))
    },
    key: (item) => noteKey(item.patient._id.toString(), item.date, item.content),
    insert: (clinicId, ready) =>
      MedicalRecord.insertMany(
        ready.map((item) => ({
          clinicId,
          patientId: item.patient._id,
          doctorId: item.doctor._id,
          type: TYPE_FOR_DEPARTMENT[item.doctor.department] ?? RECORD_TYPE.GENERAL,
          date: item.date,
          notes: item.content,
          authorUserId: item.doctor.userId ?? null,
          // Notes from the old system arrive finished: they can be added to, not rewritten.
          status: RECORD_STATUS.SIGNED,
          signedAt: item.createdAt ?? new Date(),
          signedByUserId: item.doctor.userId ?? null,
        })),
        { ordered: true },
      ),
  })
}

/**
 * Finds the clinician an author or doctor name from another system stands for:
 * the one chosen on screen for that name, else the closest name (or login name).
 */
export async function doctorMatcher(clinicId, authors = [], fields = '') {
  const doctors = await Doctor.find({ clinicId }).select(`firstName lastName department userId ${fields}`)
  // The name on each clinician's login, e.g. "Mohammed Hamza" for a doctor entered as "محمد حمزه".
  const accounts = await User.find({ _id: { $in: doctors.map((doctor) => doctor.userId).filter(Boolean) } }).select('fullName').lean()
  const accountName = new Map(accounts.map((user) => [user._id.toString(), user.fullName]))
  const accountNames = new Map(doctors.filter((doctor) => doctor.userId).map((doctor) => [doctor._id.toString(), accountName.get(doctor.userId.toString())]))
  const doctorById = new Map(doctors.map((doctor) => [doctor._id.toString(), doctor]))
  const chosen = new Map(authors.map((item) => [item.name.trim(), item.doctorId || null]))
  const authorDoctor = (name) => {
    const key = name.trim()
    if (chosen.has(key)) return chosen.get(key) ? doctorById.get(chosen.get(key)) ?? null : null
    return matchDoctorByName(doctors, key, accountNames)
  }
  return { doctors, authorDoctor }
}

/**
 * Finds the clinic's patients that rows from another system name, by file
 * number or by phone (with the row's name telling apart family members who share one).
 */
export async function patientMatcher(clinicId, parsed) {
  const [byNumber, byPhone] = await Promise.all([
    Patient.find({ clinicId, deletedAt: null, fileNumber: { $in: parsed.map((item) => item.fileNumber).filter(Boolean) } }).select('fileNumber firstName lastName'),
    Patient.find({ clinicId, deletedAt: null, phoneDigits: { $in: parsed.map((item) => phoneDigits(item.phone)).filter(Boolean) } }).select('phoneDigits firstName lastName fileNumber'),
  ])
  const patientByNumber = new Map(byNumber.map((item) => [item.fileNumber, item]))
  const patientsByPhone = new Map()
  for (const item of byPhone) patientsByPhone.set(item.phoneDigits, [...(patientsByPhone.get(item.phoneDigits) ?? []), item])
  // Family members often share a phone: the row's patient name picks the right one
  // (the whole name, else the first name), and a name matching none of them is no match.
  const patientByPhone = (phone, patientName) => {
    const list = patientsByPhone.get(phoneDigits(phone)) ?? []
    const wanted = nameWords(patientName)
    if (wanted.length === 0) return list.length === 1 ? list[0] : null
    const names = list.map((item) => ({ item, words: nameWords(`${item.firstName} ${item.lastName}`) }))
    return (
      names.find(({ words }) => words.join(' ') === wanted.join(' '))?.item ??
      names.find(({ words }) => words[0] === wanted[0])?.item ??
      null
    )
  }
  const patientIds = [...new Set([...byNumber, ...byPhone].map((item) => item._id.toString()))]
  return { patientByNumber, patientByPhone, patientsByPhone, patientIds }
}

/**
 * Matches rows from another system to patients and clinicians, then saves the
 * ready ones through the target (notes, examinations). A dry run only reports.
 */
export async function runImport(req, { rows, authors = [], dryRun = false }, target) {
  const clinicId = req.clinicId
  const today = new Date().toISOString().slice(0, 10)
  const oversight = OVERSIGHT_ROLES.includes(req.membership?.role)
  const me = oversight ? null : await findClinicianForUser(clinicId, req.user)
  if (!oversight && !me) throw new ApiError(403, 'Only clinicians can import notes')

  const { authorDoctor } = await doctorMatcher(clinicId, authors)

  const parsed = rows.map((row) => {
    const content = target.content(row)
    const createdAt = parseTimestamp(row.date ?? '')
    const date = createdAt ? createdAt.toISOString().slice(0, 10) : normalizeDate(row.date ?? '', today)
    return {
      line: row.line,
      fileNumber: normalizeFileNumber(row.fileNumber ?? ''),
      phone: normalizePhone(row.phone ?? ''),
      patientName: String(row.patientName ?? '').trim().slice(0, 160),
      author: String(row.author ?? '').trim().slice(0, 120),
      sourceId: String(row.sourceId ?? '').trim(),
      content,
      date: date && date <= today ? date : today,
      createdAt,
    }
  })

  const { patientByNumber, patientByPhone, patientsByPhone, patientIds } = await patientMatcher(clinicId, parsed)
  const seen = new Set(await target.existingKeys(clinicId, patientIds))

  const authorCounts = new Map()
  // A clinician imports only onto files of patients already on their care team,
  // like writing a note by hand; other patients are not even named back to them.
  const scope = oversight ? null : await clinicalScope(req)
  const visible = (patient) => (patient && (oversight || canReadPatient(scope, patient._id)) ? patient : null)
  const results = parsed.map((item) => {
    const patient = visible((item.fileNumber && patientByNumber.get(item.fileNumber)) || patientByPhone(item.phone, item.patientName))
    const doctor = item.author ? authorDoctor(item.author) : null
    if (item.author) {
      const entry = authorCounts.get(item.author) ?? { name: item.author, doctorId: doctor?._id.toString() ?? null, count: 0 }
      entry.count += 1
      authorCounts.set(item.author, entry)
    }
    // A row with only a phone that several visible patients share can't be placed on one file.
    const sharedPhone = !patient && !item.fileNumber && nameWords(item.patientName).length === 0 &&
      (patientsByPhone.get(phoneDigits(item.phone)) ?? []).filter((one) => visible(one)).length > 1
    let status = 'ready'
    if (target.isEmpty(item)) status = 'empty'
    else if (sharedPhone) status = 'shared-phone'
    else if (!patient) status = 'no-patient'
    else if (!doctor) status = 'no-author'
    else if (!oversight && doctor._id.toString() !== me._id.toString()) status = 'not-yours'
    else {
      const key = target.key({ ...item, patient })
      if (seen.has(key)) status = 'duplicate'
      seen.add(key)
    }
    return { ...item, patient, doctor, status }
  })

  const ready = results.filter((item) => item.status === 'ready')
  if (!dryRun && ready.length) {
    await target.insert(clinicId, ready)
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
    skipped: results.length - ready.length - count('duplicate'),
    authors: [...authorCounts.values()],
    rows: results.map((item) => ({
      line: item.line,
      status: item.status,
      patientName: item.patient ? `${item.patient.firstName} ${item.patient.lastName}`.trim() : item.patientName,
      fileNumber: item.patient?.fileNumber ?? item.fileNumber,
      date: item.date,
      author: item.author,
    })),
  }
}
