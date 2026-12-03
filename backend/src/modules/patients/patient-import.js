// Turns one spreadsheet row from another clinic system into patient fields.
// Pure functions only, so the rules can be unit tested without a database.
//
// Errors stop a row from being imported. Warnings do not: the patient is
// imported and the unreadable value is left empty for staff to complete.

export const IMPORT_FIELDS = [
  'firstName',
  'lastName',
  'fullName',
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

export const MAX_IMPORT_ROWS = 2000

const ARABIC_DIGITS = /[٠-٩۰-۹]/g

/** Arabic-Indic and Persian digits (٠١٢ / ۰۱۲) become 0-9. */
export function latinDigits(value) {
  return String(value ?? '').replace(ARABIC_DIGITS, (char) => {
    const code = char.charCodeAt(0)
    return String(code >= 0x06f0 ? code - 0x06f0 : code - 0x0660)
  })
}

function clean(value, max) {
  return latinDigits(value).replace(/\s+/g, ' ').trim().slice(0, max)
}

/**
 * Egyptian mobiles arrive as 01012345678, +201012345678, 00201012345678, or
 * 1012345678 when Excel dropped the leading zero. They are all stored as
 * 01012345678 so duplicates are found whichever way they were typed.
 */
export function normalizePhone(value) {
  const raw = clean(value, 40)
  const digits = raw.replace(/\D/g, '')
  if (/^(?:0020|20)1\d{9}$/.test(digits)) return `0${digits.slice(-10)}`
  if (/^1[0125]\d{8}$/.test(digits)) return `0${digits}`
  if (/^01[0125]\d{8}$/.test(digits)) return digits
  if (digits.length < 8 || digits.length > 15) return ''
  return raw.startsWith('+') ? `+${digits}` : digits
}

function isRealDate(year, month, day) {
  const date = new Date(Date.UTC(year, month - 1, day))
  return date.getUTCFullYear() === year && date.getUTCMonth() === month - 1 && date.getUTCDate() === day
}

function pad(value) {
  return String(value).padStart(2, '0')
}

/**
 * Accepts 1990-05-21, 1990/5/21, 21/05/1990, 21-5-1990, 21.5.1990 (day
 * first, as written in Egypt), an ISO timestamp, or an Excel date serial
 * number. Returns YYYY-MM-DD, or '' if the value is not a plausible birth date.
 */
export function normalizeDate(value, today = new Date().toISOString().slice(0, 10)) {
  const raw = clean(value, 40)
  if (!raw) return ''
  let year
  let month
  let day
  let match
  if ((match = raw.match(/^(\d{4})[-/.](\d{1,2})[-/.](\d{1,2})(?:[T ].*)?$/))) {
    ;[, year, month, day] = match
  } else if ((match = raw.match(/^(\d{1,2})[-/.](\d{1,2})[-/.](\d{4})$/))) {
    ;[, day, month, year] = match
  } else if ((match = raw.match(/^(\d{3,5})(?:\.0+)?$/))) {
    // Excel counts days from 1899-12-30.
    const date = new Date(Date.UTC(1899, 11, 30) + Number(match[1]) * 86_400_000)
    year = date.getUTCFullYear()
    month = date.getUTCMonth() + 1
    day = date.getUTCDate()
  } else {
    return ''
  }
  ;[year, month, day] = [Number(year), Number(month), Number(day)]
  if (!isRealDate(year, month, day) || year < 1900) return ''
  const result = `${year}-${pad(month)}-${pad(day)}`
  return result > today ? '' : result
}

function arabicKey(value) {
  return String(value ?? '')
    .toLowerCase()
    .replace(/[ً-ْـ]/g, '')
    .replace(/[أإآ]/g, 'ا')
    .replace(/ى/g, 'ي')
    .replace(/[^\p{L}]/gu, '')
}

const GENDERS = {
  male: ['male', 'm', 'man', 'ذكر', 'ذ', 'رجل', 'ولد'],
  female: ['female', 'f', 'woman', 'انثى', 'أ', 'سيده', 'سيدة', 'امراه', 'امرأة', 'بنت'],
}

/** Returns 'male', 'female', or '' when the value is empty or unreadable. */
export function normalizeGender(value) {
  const key = arabicKey(value)
  if (!key) return ''
  for (const [gender, words] of Object.entries(GENDERS)) {
    if (words.some((word) => arabicKey(word) === key)) return gender
  }
  return ''
}

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/

/** Splits "Ahmed Mohamed Ali" into first name "Ahmed" and last name "Mohamed Ali". */
function splitName(value) {
  const parts = clean(value, 160).split(' ').filter(Boolean)
  return { firstName: parts[0] ?? '', lastName: parts.slice(1).join(' ') }
}

/**
 * @returns {{ value: object, errors: string[], warnings: string[] }}
 *   errors: 'name' | 'phone'
 *   warnings: 'email' | 'dateOfBirth' | 'gender' (unreadable, left empty) and
 *   'incomplete' (no birth date or gender to complete later)
 */
export function normalizeImportRow(row, today) {
  const errors = []
  const warnings = []

  let firstName = clean(row.firstName, 80)
  let lastName = clean(row.lastName, 80)
  if (row.fullName && (!firstName || !lastName)) {
    const split = splitName(row.fullName)
    firstName ||= split.firstName
    lastName ||= split.lastName
  } else if (firstName && !lastName && firstName.includes(' ')) {
    // A full name typed into the first-name column.
    ;({ firstName, lastName } = splitName(firstName))
  }
  if (!firstName || !lastName) errors.push('name')

  const phone = normalizePhone(row.phone)
  if (!phone) errors.push('phone')

  let email = clean(row.email, 120).toLowerCase()
  if (email && !EMAIL.test(email)) {
    warnings.push('email')
    email = ''
  }

  const dateOfBirth = normalizeDate(row.dateOfBirth, today)
  if (clean(row.dateOfBirth, 40) && !dateOfBirth) warnings.push('dateOfBirth')

  const gender = normalizeGender(row.gender)
  if (clean(row.gender, 40) && !gender) warnings.push('gender')

  if (!dateOfBirth || !gender) warnings.push('incomplete')

  return {
    value: {
      firstName,
      lastName,
      phone,
      phoneDigits: phone.replace(/\D/g, ''),
      email,
      dateOfBirth,
      gender,
      address: clean(row.address, 300),
      nationalId: clean(row.nationalId, 30),
      notes: latinDigits(row.notes).trim().slice(0, 2000),
      emergencyContact: {
        name: clean(row.emergencyName, 120),
        relationship: '',
        phone: row.emergencyPhone ? normalizePhone(row.emergencyPhone) || clean(row.emergencyPhone, 30) : '',
      },
    },
    errors,
    warnings,
  }
}
