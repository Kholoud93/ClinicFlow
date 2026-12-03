import type { PatientImportField, PatientImportRow } from '../../../types/patient.types.ts'

/** Header names other systems commonly use, in English and Arabic. */
const ALIASES: Record<PatientImportField, string[]> = {
  firstName: ['first name', 'firstname', 'given name', 'الاسم الأول', 'الاسم الاول'],
  lastName: ['last name', 'lastname', 'surname', 'family name', 'اسم العائلة', 'الاسم الأخير', 'اللقب'],
  fullName: ['name', 'full name', 'patient name', 'patient', 'الاسم', 'اسم المريض', 'الاسم بالكامل', 'الاسم الكامل', 'المريض'],
  phone: [
    'phone', 'mobile', 'phone number', 'mobile number', 'tel', 'telephone', 'cell', 'whatsapp',
    'الموبايل', 'الهاتف', 'رقم الهاتف', 'رقم الموبايل', 'التليفون', 'رقم التليفون', 'الجوال', 'المحمول', 'واتساب',
  ],
  email: ['email', 'e-mail', 'mail', 'البريد الإلكتروني', 'البريد', 'الإيميل', 'الايميل'],
  dateOfBirth: ['date of birth', 'dob', 'birth date', 'birthdate', 'birthday', 'تاريخ الميلاد', 'الميلاد'],
  gender: ['gender', 'sex', 'النوع', 'الجنس'],
  address: ['address', 'العنوان'],
  nationalId: ['national id', 'national number', 'id number', 'nid', 'الرقم القومي', 'رقم البطاقة', 'الرقم القومى'],
  notes: ['notes', 'note', 'comments', 'remarks', 'ملاحظات', 'ملاحظة'],
  emergencyName: ['emergency contact', 'emergency contact name', 'emergency name', 'جهة الطوارئ', 'اسم جهة الطوارئ', 'اسم الطوارئ'],
  emergencyPhone: ['emergency phone', 'emergency contact phone', 'emergency number', 'هاتف الطوارئ', 'رقم الطوارئ', 'تليفون الطوارئ'],
}

/** The columns in the downloadable template, in order. */
export const templateFields: PatientImportField[] = [
  'firstName',
  'lastName',
  'phone',
  'email',
  'dateOfBirth',
  'gender',
  'address',
  'nationalId',
  'notes',
  'emergencyName',
  'emergencyPhone',
]

function headerKey(value: string) {
  return value
    .toLowerCase()
    .replace(/[ً-ْـ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/ة/g, 'ه')
    .replace(/[^\p{L}\p{N}]/gu, '')
}

const LOOKUP = new Map<string, PatientImportField>(
  (Object.entries(ALIASES) as [PatientImportField, string[]][]).flatMap(([field, names]) =>
    names.map((name) => [headerKey(name), field] as const),
  ),
)

export type ColumnMatch = { header: string; field: PatientImportField | null }

/** The first row that looks like headers (has a name and a phone column). */
export function findHeaderRow(rows: string[][], extra: Record<string, PatientImportField> = {}) {
  const limit = Math.min(rows.length, 10)
  for (let index = 0; index < limit; index += 1) {
    const fields = matchColumns(rows[index], extra).map((item) => item.field)
    const hasName = fields.includes('fullName') || fields.includes('firstName')
    if (hasName && fields.includes('phone')) return index
  }
  return -1
}

/** Which patient field each column holds, with the template's own (translated) headers counted too. */
export function matchColumns(headers: string[], extra: Record<string, PatientImportField> = {}): ColumnMatch[] {
  const extraKeys = new Map(Object.entries(extra).map(([header, field]) => [headerKey(header), field]))
  const used = new Set<PatientImportField>()
  return headers.map((header) => {
    const key = headerKey(header)
    const field = extraKeys.get(key) ?? LOOKUP.get(key) ?? null
    if (!field || used.has(field)) return { header, field: null }
    used.add(field)
    return { header, field }
  })
}

/** Data rows (skipping blank ones) keyed by field, with their spreadsheet line number. */
export function buildImportRows(rows: string[][], headerIndex: number, columns: ColumnMatch[]): PatientImportRow[] {
  const result: PatientImportRow[] = []
  rows.slice(headerIndex + 1).forEach((cells, offset) => {
    if (!cells.some(Boolean)) return
    const row: PatientImportRow = { line: headerIndex + offset + 2 }
    columns.forEach(({ field }, index) => {
      if (field && cells[index]) row[field] = cells[index].slice(0, 2000)
    })
    result.push(row)
  })
  return result
}

function csvCell(value: string) {
  return /[",\n\r]/.test(value) ? `"${value.replace(/"/g, '""')}"` : value
}

/** A UTF-8 CSV (with BOM, so Excel shows Arabic correctly) holding just the header row. */
export function templateCsv(headers: string[]) {
  return `\uFEFF${headers.map(csvCell).join(',')}\r\n`
}
