import { z } from 'zod'
import { phoneDigits } from '../../utils/phone-digits.js'
import { IMPORT_FIELDS, MAX_IMPORT_ROWS } from './patient-import.js'
import { CONSENT_TYPES, MARITAL_STATUSES, PATIENT_TITLES, REFERRAL_SOURCES, RISK_FLAG_LEVELS, SPECIAL_DISCOUNT_KINDS } from './patient.model.js'

// A patient's standing discount: VIP, colleague or other. Only the owner sets it.
const specialDiscountBody = z
  .object({
    kind: z.enum(SPECIAL_DISCOUNT_KINDS),
    type: z.enum(['percent', 'fixed']).default('percent'),
    value: z.number().min(0).default(0),
    note: z.string().trim().max(300).optional(),
  })
  .refine((body) => body.type !== 'percent' || body.value <= 100, {
    message: 'A percentage discount is at most 100',
    path: ['value'],
  })
  // A VIP carries the reason why, for reception to see.
  .refine((body) => body.kind !== 'vip' || Boolean(body.note?.trim()), {
    message: 'Write why this patient is a VIP',
    path: ['note'],
  })
  // A VIP may be marked with no discount; a colleague or other needs one.
  .refine((body) => !body.kind || body.kind === 'vip' || body.value > 0, {
    message: 'Enter the discount amount',
    path: ['value'],
  })

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

export const createPatientSchema = z.object({
  body: z.object({
    title: z.enum(PATIENT_TITLES).optional(),
    firstName: z.string().trim().min(2).max(80),
    lastName: z.string().trim().min(2).max(80),
    email: z.string().trim().email().or(z.literal('')).optional(),
    phone: z.string().trim().min(8).max(30).refine((value) => phoneDigits(value).length >= 8, 'Enter a phone number with at least 8 digits'),
    secondPhone: z.string().trim().max(30).optional(),
    dateOfBirth: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    gender: z.enum(['female', 'male']),
    status: z.enum(['active', 'inactive']).optional(),
    notes: z.string().trim().max(2000).optional(),
    address: z.string().trim().max(300).optional(),
    nationalId: z.string().trim().max(30).optional(),
    nationality: z.string().trim().max(60).optional(),
    maritalStatus: z.enum(MARITAL_STATUSES).optional(),
    occupation: z.string().trim().max(120).optional(),
    allergies: z.string().trim().max(300).optional(),
    primaryDoctorId: z.string().min(1).nullable().optional(),
    primaryTherapistId: z.string().min(1).nullable().optional(),
    tags: z.array(z.string().trim().min(1).max(40)).max(20).optional(),
    insuranceCompany: z.string().trim().max(120).optional(),
    insuranceNumber: z.string().trim().max(60).optional(),
    contractId: z.union([z.string().regex(/^[a-f\d]{24}$/i), z.literal(''), z.null()]).optional(),
    referralDetails: z.string().trim().max(300).optional(),
    referredByPatientId: z.string().trim().min(1).nullable().optional(),
    emergencyContact: z
      .object({
        name: z.string().trim().max(120).optional(),
        relationship: z.string().trim().max(60).optional(),
        phone: z.string().trim().max(30).optional(),
      })
      .optional(),
    referralSource: z.enum(REFERRAL_SOURCES).optional(),
    // Set with the new patient; the owner alone may (checked in the controller).
    specialDiscount: specialDiscountBody.optional(),
  }),
})

export const updatePatientSchema = z.object({
  params: z.object({ patientId: z.string().min(1) }),
  body: createPatientSchema.shape.body.omit({ specialDiscount: true }).partial(),
})

export const patientIdSchema = z.object({
  params: z.object({ patientId: z.string().min(1) }),
})

export const listPatientsSchema = z.object({
  query: z.object({
    page: z.string().optional(),
    limit: z.string().optional(),
    search: z.string().optional(),
    status: z.enum(['active', 'inactive', 'all']).optional(),
    // 'flagged' = moderate or high risk.
    risk: z.enum(['flagged', ...RISK_FLAG_LEVELS]).optional(),
  }),
})

export const riskFlagSchema = z.object({
  params: z.object({ patientId: z.string().min(1) }),
  body: z.object({
    level: z.enum(RISK_FLAG_LEVELS),
    note: z.string().trim().max(1000).optional(),
  }),
})

export const specialDiscountSchema = z.object({
  params: z.object({ patientId: z.string().min(1) }),
  body: specialDiscountBody,
})



export const addConsentSchema = z.object({
  params: z.object({ patientId: z.string().min(1) }),
  body: z.object({
    type: z.enum(CONSENT_TYPES),
    givenOn: day,
  }),
})

export const withdrawConsentSchema = z.object({
  params: z.object({ patientId: z.string().min(1), consentId: z.string().min(1) }),
})

// Spreadsheet cells arrive as raw text; patient-import.js reads and cleans them.
const importCell = z.string().max(2000).optional()

export const importPatientsSchema = z.object({
  body: z.object({
    dryRun: z.boolean().optional(),
    rows: z
      .array(
        z.object({
          line: z.number().int().min(1),
          ...Object.fromEntries(IMPORT_FIELDS.map((field) => [field, importCell])),
        }),
      )
      .min(1)
      .max(MAX_IMPORT_ROWS),
  }),
})

export const exportLogSchema = z.object({
  body: z.object({
    patients: z.number().int().min(0).max(100_000),
    records: z.number().int().min(0).max(1_000_000).optional(),
  }),
})
