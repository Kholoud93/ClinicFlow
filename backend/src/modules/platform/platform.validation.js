import { z } from 'zod'
import { CLINIC_TYPES, clinicProfile } from '../../constants/clinic-types.js'
import { PLANS } from '../../constants/plans.js'
import { CLINIC_STATUS, DEPARTMENTS } from '../../constants/roles.js'
import { CLINIC_STRUCTURES, DISCOUNT_MODES, SUBSCRIPTION_PAYMENT_METHODS, SUBSCRIPTION_STATUS } from '../clinics/clinic.model.js'

const optionalUrl = z.preprocess((value) => {
  if (value == null) {
    return ''
  }
  const trimmed = String(value).trim()
  if (!trimmed) {
    return ''
  }
  if (!/^https?:\/\//i.test(trimmed)) {
    return `https://${trimmed}`
  }
  return trimmed
}, z.union([z.literal(''), z.string().url()]))

const clockTime = z.preprocess((value) => {
  const raw = String(value ?? '').trim()
  const match = raw.match(/^(\d{1,2}):(\d{2})/)
  if (!match) {
    return raw
  }
  return `${String(Number(match[1])).padStart(2, '0')}:${match[2]}`
}, z.string().regex(/^\d{2}:\d{2}$/))

const workingHour = z.object({
  day: z.number().int().min(0).max(6),
  enabled: z.boolean(),
  start: clockTime,
  end: clockTime,
})

const specialtyInput = z.object({
  name: z.string().trim().min(2).max(120),
  department: z.enum(DEPARTMENTS),
  description: z.string().trim().max(500).optional(),
})

const ownerInput = z.object({
  fullName: z.string().trim().min(2).max(160).optional(),
  email: z.string().trim().email().optional(),
  phone: z.string().trim().min(8).max(30).optional(),
  password: z.string().min(8).max(128).optional(),
  existingUserId: z.string().min(1).optional(),
  reuseExisting: z.boolean().optional(),
}).superRefine((value, ctx) => {
  if (value.existingUserId) {
    return
  }
  if (!value.email) {
    ctx.addIssue({ code: 'custom', message: 'Owner email is required', path: ['email'] })
  }
  if (value.reuseExisting) {
    return
  }
  if (!value.fullName) {
    ctx.addIssue({ code: 'custom', message: 'Owner full name is required', path: ['fullName'] })
  }
  if (!value.password) {
    ctx.addIssue({ code: 'custom', message: 'Owner password is required', path: ['password'] })
  }
  if (!value.phone) {
    ctx.addIssue({ code: 'custom', message: 'Owner phone is required', path: ['phone'] })
  }
})

const clinicBody = z.object({
  name: z.string().trim().min(2).max(160),
  structure: z.enum(CLINIC_STRUCTURES).optional(),
  slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
  description: z.string().trim().max(2000).optional(),
  phone: z.string().trim().min(8).max(30),
  email: z.string().trim().email(),
  website: optionalUrl.optional(),
  country: z.literal('Egypt'),
  city: z.string().trim().min(2).max(100),
  area: z.string().trim().max(120).optional(),
  address: z.string().trim().min(3).max(200),
  buildingNumber: z.string().trim().max(40).optional(),
  mapsUrl: optionalUrl.optional(),
  logo: z.preprocess((value) => {
    if (value == null) return ''
    return String(value).trim()
  }, z.string().max(500)).optional(),
  timezone: z.string().trim().min(2).max(80).optional(),
  specialties: z.array(specialtyInput).min(1).max(40),
  owner: ownerInput,
  workingHours: z.array(workingHour).length(7).optional(),
  plan: z.enum(PLANS).optional(),
  annualFee: z.number().min(0).optional(),
  subscriptionDiscount: z.object({
    mode: z.enum(DISCOUNT_MODES),
    percent: z.number().min(0).max(100).optional().default(0),
    firstPrice: z.number().min(0).max(10_000_000).optional().default(0),
  }).optional(),
  subscriptionStatus: z.enum(Object.values(SUBSCRIPTION_STATUS)).optional(),
  subscriptionStartsAt: z.string().datetime().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).optional(),
  subscriptionEndsAt: z.string().datetime().or(z.string().regex(/^\d{4}-\d{2}-\d{2}$/)).or(z.literal('')).nullable().optional(),
  status: z.enum([CLINIC_STATUS.ACTIVE, CLINIC_STATUS.SUSPENDED, CLINIC_STATUS.TRIAL]).optional(),
})

export const createPlatformClinicSchema = z.object({
  body: clinicBody.extend({
    type: z.enum(CLINIC_TYPES),
  }).superRefine((value, ctx) => {
    const allowed = new Set(clinicProfile(value.type).departments)
    value.specialties.forEach((item, index) => {
      if (!allowed.has(item.department)) {
        ctx.addIssue({
          code: 'custom',
          message: 'This department is not part of this clinic type',
          path: ['specialties', index, 'department'],
        })
      }
    })
  }),
})

export const updatePlatformClinicSchema = z.object({
  params: z.object({
    clinicId: z.string().min(1),
  }),
  body: clinicBody.omit({ owner: true }).partial().refine((value) => Object.keys(value).length > 0, {
    message: 'At least one field is required',
  }),
})

export const listPlatformClinicsSchema = z.object({
  query: z.object({
    page: z.string().optional(),
    limit: z.string().optional(),
    search: z.string().optional(),
    status: z.enum(Object.values(CLINIC_STATUS)).optional(),
    subscriptionStatus: z.enum(Object.values(SUBSCRIPTION_STATUS)).optional(),
    due: z.enum(['expiring', 'dormant']).optional(),
  }).passthrough(),
})

const clinicParams = z.object({ clinicId: z.string().regex(/^[a-f\d]{24}$/i) })

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const amount = z.number().min(0).max(10_000_000)
const method = z.enum(SUBSCRIPTION_PAYMENT_METHODS)

export const renewClinicSchema = z.object({
  params: clinicParams,
  body: z.object({
    amountDue: amount.optional(),
    amount: amount.optional(),
    method: method.optional(),
    paidAt: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    note: z.string().trim().max(300).optional(),
  }),
})

export const clinicNotesSchema = z.object({
  params: clinicParams,
  body: z.object({ notes: z.string().trim().max(4000) }),
})

export const ownerPasswordSchema = z.object({
  params: clinicParams,
  body: z.object({ password: z.string().min(8).max(128) }),
})

export const ownerEmailSchema = z.object({
  params: clinicParams,
  body: z.object({ email: z.string().trim().email().max(200) }),
})

export const clinicLogoSchema = z.object({
  params: clinicParams,
  body: z.object({ dataUrl: z.string().max(450_000) }),
})

export const clinicLogoParamsSchema = z.object({ params: clinicParams })

export const platformLogsSchema = z.object({
  query: z.object({
    page: z.string().optional(),
    limit: z.string().optional(),
    clinicId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  }).passthrough(),
})

export const collectPaymentSchema = z.object({
  params: clinicParams,
  body: z.object({
    amount: amount.positive(),
    method: method.optional(),
    paidAt: day.optional(),
    note: z.string().trim().max(300).optional(),
  }),
})

const paymentParams = clinicParams.extend({ paymentId: z.string().regex(/^[a-f\d]{24}$/i) })

export const updatePaymentSchema = z.object({
  params: paymentParams,
  body: z.object({
    amount: amount.optional(),
    amountDue: amount.optional(),
    method: method.optional(),
    paidAt: day.optional(),
    periodEndsAt: day.optional(),
    note: z.string().trim().max(300).optional(),
  }).refine((value) => Object.keys(value).length > 0, { message: 'Nothing to change' }),
})

export const paymentIdSchema = z.object({ params: paymentParams })
