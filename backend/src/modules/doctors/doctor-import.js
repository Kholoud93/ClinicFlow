import mongoose from 'mongoose'
import { ApiError } from '../../utils/api-error.js'
import { normalizePhone } from '../patients/patient-import.js'
import { Specialty } from '../specialties/specialty.model.js'
import { Doctor } from './doctor.model.js'

export const MAX_DOCTOR_IMPORT_ROWS = 500

/** What a row may carry; the app has already matched the specialty column to one of the clinic's. */
export const DOCTOR_IMPORT_FIELDS = ['fullName', 'firstName', 'lastName', 'specialtyId', 'email', 'phone', 'yearsExperience', 'bio']

const EMAIL = /^[^\s@]+@[^\s@]+\.[^\s@]+$/
// "د. أحمد", "دكتورة سارة", "Dr. Ahmed": the title is not part of the name.
// A title counts only as a whole word, so "Drew" or "Doctorow" keep their names.
const TITLE = /^(?:(?:(?:ال)?دكتور[هة]?|أستاذ[هة]?|dr|doctor|prof)(?:\.\s*|\s+|$)|(?:د|أ)\s*[./]\s*)/i

function clean(value, max) {
  return String(value ?? '')
    .replace(/[٠-٩]/g, (digit) => String(digit.charCodeAt(0) - 0x0660))
    .replace(/\s+/g, ' ')
    .trim()
    .slice(0, max)
}

export function names(row) {
  let first = clean(row.firstName, 80).replace(TITLE, '')
  let last = clean(row.lastName, 80)
  if (!first && !last) {
    const parts = clean(row.fullName, 160).replace(TITLE, '').split(' ').filter(Boolean)
    first = parts[0] ?? ''
    last = parts.slice(1).join(' ')
  }
  return { firstName: first.slice(0, 80), lastName: last.slice(0, 80) }
}

/**
 * Checks (dryRun) or adds a list of clinicians. A row needs a name of two words, an email
 * not used in this clinic or earlier in the file, a phone, and one of the clinic's specialties.
 */
export async function importDoctors(clinicId, rows, { dryRun = false } = {}) {
  const [specialties, existing] = await Promise.all([
    Specialty.find({ clinicId }).lean(),
    Doctor.find({ clinicId }, 'email').lean(),
  ])
  const specialtyById = new Map(specialties.map((item) => [String(item._id), item]))
  const taken = new Set(existing.map((item) => item.email))
  const seen = new Set()

  const results = rows.map((row) => {
    const errors = []
    const warnings = []
    const { firstName, lastName } = names(row)
    if (firstName.length < 2 || lastName.length < 2) errors.push('name')
    const email = clean(row.email, 200).toLowerCase()
    if (!EMAIL.test(email)) errors.push('email')
    const phone = normalizePhone(row.phone)
    if (phone.length < 8) errors.push('phone')
    const specialty = mongoose.isValidObjectId(row.specialtyId) ? specialtyById.get(String(row.specialtyId)) : null
    if (!specialty) errors.push('specialty')
    let yearsExperience = 0
    const years = clean(row.yearsExperience, 10)
    if (years) {
      // "12 سنة" reads as 12; text with no number at all is not 0.
      const digits = years.replace(/[^\d.]/g, '')
      const parsed = digits ? Number(digits) : Number.NaN
      if (Number.isInteger(parsed) && parsed >= 0 && parsed <= 80) yearsExperience = parsed
      else warnings.push('years')
    }

    let status = 'ready'
    let duplicateOf = ''
    if (errors.length > 0) status = 'invalid'
    else if (taken.has(email)) {
      status = 'duplicate'
      duplicateOf = 'existing'
    } else if (seen.has(email)) {
      status = 'duplicate'
      duplicateOf = 'file'
    }
    if (EMAIL.test(email)) seen.add(email)
    return {
      line: row.line,
      status,
      duplicateOf,
      errors,
      warnings,
      value: {
        firstName,
        lastName,
        email,
        phone,
        specialty,
        yearsExperience,
        bio: clean(row.bio, 2000),
      },
    }
  })

  const ready = results.filter((item) => item.status === 'ready')
  if (!dryRun && ready.length > 0) {
    try {
      await Doctor.insertMany(
        ready.map(({ value }) => ({
          clinicId,
          firstName: value.firstName,
          lastName: value.lastName,
          specialtyId: value.specialty._id,
          specialtyIds: [value.specialty._id],
          department: value.specialty.department,
          email: value.email,
          phone: value.phone,
          status: 'active',
          yearsExperience: value.yearsExperience,
          bio: value.bio,
          serviceIds: [],
        })),
        { ordered: true },
      )
    } catch (error) {
      // Someone added one of these emails meanwhile.
      if (error?.code === 11000) throw new ApiError(409, 'A clinician with one of these emails was just added; check the file again')
      throw error
    }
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
    rows: results.map(({ line, status, duplicateOf, errors, warnings, value }) => ({
      line,
      status,
      duplicateOf,
      errors,
      warnings,
      firstName: value.firstName,
      lastName: value.lastName,
      email: value.email,
      phone: value.phone,
      specialtyId: value.specialty ? String(value.specialty._id) : '',
    })),
  }
}
