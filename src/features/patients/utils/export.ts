import type { TFunction } from 'i18next'
import type { Doctor } from '../../../types/doctor.types.ts'
import type { Patient } from '../../../types/patient.types.ts'
import type { MedicalRecord } from '../../../types/record.types.ts'
import { fullName } from '../../../utils/people.ts'

// Exports use the same Arabic column names as Dentolize's, so a file taken
// out of here can be brought back in (here or there) without renaming columns.

// A cell starting with = + - @ (or a tab/CR) runs as a formula in Excel; a leading ' keeps it text.
// Plain numbers and phone numbers (+2010…, -50) are left as they are.
const FORMULA_START = /^[=+\-@\t\r]/
const PLAIN_NUMBER = /^[+-]?[\d\s().-]+$/

export function csvCell(value: string | number | null | undefined) {
  let text = value === null || value === undefined ? '' : String(value)
  if (FORMULA_START.test(text) && !PLAIN_NUMBER.test(text)) text = `'${text}`
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}

/** A UTF-8 CSV with BOM, so Excel shows Arabic correctly. */
export function toCsv(rows: Array<Array<string | number | null | undefined>>) {
  return `\uFEFF${rows.map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`
}

export function downloadCsv(name: string, content: string) {
  const url = URL.createObjectURL(new Blob([content], { type: 'text/csv;charset=utf-8' }))
  const link = Object.assign(document.createElement('a'), { href: url, download: name })
  document.body.append(link)
  link.click()
  link.remove()
  setTimeout(() => URL.revokeObjectURL(url), 1000)
}

const pad = (value: number) => String(value).padStart(2, '0')

/** YYYY-MM-DD -> DD/MM/YYYY, as written in Egypt. */
function dayFirst(value: string) {
  const [year, month, day] = value.slice(0, 10).split('-')
  return year && month && day ? `${day}/${month}/${year}` : ''
}

/** A record's date with the time it was written, e.g. 05/12/2026 12:02:49. */
function stamp(date: string, createdAt?: string) {
  const at = createdAt ? new Date(createdAt) : null
  const time = at && !Number.isNaN(at.getTime()) ? `${pad(at.getHours())}:${pad(at.getMinutes())}:${pad(at.getSeconds())}` : '00:00:00'
  return `${dayFirst(date)} ${time}`
}

const PATIENT_COLUMNS: Array<[string, (patient: Patient, doctors: Doctor[]) => string | number | null]> = [
  ['الإسم الأول', (p) => p.firstName],
  ['إسم العائلة', (p) => p.lastName],
  ['رقم الملف', (p) => p.fileNumber],
  ['رقم الهاتف', (p) => p.phone],
  ['الهاتف الثاني', (p) => p.secondPhone],
  ['البريد الإلكتروني', (p) => p.email],
  ['الجنس', (p) => p.gender],
  ['تاريخ الميلاد', (p) => (p.dateOfBirth ? dayFirst(p.dateOfBirth) : '')],
  ['اللقب', (p) => p.title],
  ['الحالة الاجتماعية', (p) => p.maritalStatus],
  ['الوظيفة', (p) => p.occupation],
  ['الجنسية', (p) => p.nationality],
  ['رقم الهوية الوطنية', (p) => p.nationalId],
  ['العنوان', (p) => p.address],
  ['شركة التأمين', (p) => p.insuranceCompany],
  ['رقم العضوية/الوثيقة', (p) => p.insuranceNumber],
  ['الإحالة', (p) => p.referralSource],
  ['تفاصيل الإحالة', (p) => p.referralDetails],
  ['الاسم الأول لجهة اتصال الطوارئ', (p) => p.emergencyContact.name],
  ['رقم هاتف جهة اتصال الطوارئ', (p) => p.emergencyContact.phone],
  ['صلة القرابة', (p) => p.emergencyContact.relationship],
  ['طبيب', (p, doctors) => {
    const doctor = doctors.find((item) => item.id === p.primaryDoctorId)
    return doctor ? fullName(doctor) : ''
  }],
  ['الوسوم', (p) => p.tags.join('، ')],
  ['تفاصيل', (p) => p.notes],
  ['معطل', (p) => (p.status === 'inactive' ? 'true' : 'false')],
  ['تم الإنشاء', (p) => (p.createdAt ? dayFirst(p.createdAt) : '')],
]

export function patientsCsv(patients: Patient[], doctors: Doctor[]) {
  return toCsv([
    ['#', ...PATIENT_COLUMNS.map(([header]) => header)],
    ...patients.map((patient, index) => [index + 1, ...PATIENT_COLUMNS.map(([, value]) => value(patient, doctors))]),
  ])
}

/** Everything written in a note, as plain text with a label before each part. */
function recordText(record: MedicalRecord, t: TFunction) {
  const parts: Array<[string, string]> = [
    [t('records.chiefComplaint'), record.reason],
    [t('records.complaintInformant'), record.complaintInformant],
    [t('records.historyOfPresentIllness'), record.historyOfPresentIllness],
    [t('records.diagnosis'), [record.diagnosis, record.diagnosisCode].filter(Boolean).join(' - ')],
    [t('records.differentialDiagnosis'), record.differentialDiagnosis],
    [t('records.plan'), record.treatment],
    [t('records.interventions'), record.session?.interventions ?? ''],
    [t('records.homework'), record.session?.homework ?? ''],
  ]
  const labelled = parts.filter(([, value]) => value?.trim()).map(([label, value]) => `${label}: ${value.trim()}`)
  const addenda = record.addenda.map((item) => `${t('records.addendumText')}: ${item.text}`)
  return [record.notes?.trim(), ...labelled, ...addenda].filter(Boolean).join('\n\n')
}

export function recordsCsv(records: MedicalRecord[], patients: Patient[], doctors: Doctor[], t: TFunction) {
  const patientById = new Map(patients.map((patient) => [patient.id, patient]))
  const doctorById = new Map(doctors.map((doctor) => [doctor.id, doctor]))
  const sorted = [...records].sort((a, b) => b.date.localeCompare(a.date))
  return toCsv([
    ['#', 'تفاصيل', 'تم الإنشاء', 'تم الإنشاء بواسطة', 'المريض', 'رقم ملف المريض', 'رقم الهاتف', 'الجنس', 'نوع السجل'],
    ...sorted.map((record, index) => {
      const patient = patientById.get(record.patientId)
      const doctor = doctorById.get(record.doctorId)
      return [
        index + 1,
        recordText(record, t),
        stamp(record.date, (record as MedicalRecord & { createdAt?: string }).createdAt),
        doctor ? fullName(doctor) : '',
        patient ? fullName(patient) : '',
        patient?.fileNumber ? `#${patient.fileNumber}` : '',
        patient?.phone ?? '',
        patient?.gender ?? '',
        t(`records.types.${record.type}`),
      ]
    }),
  ])
}

/** A file name with today's date, e.g. patients-2026-12-05.csv. */
export function exportName(kind: string) {
  const now = new Date()
  return `${kind}-${now.getFullYear()}-${pad(now.getMonth() + 1)}-${pad(now.getDate())}.csv`
}
