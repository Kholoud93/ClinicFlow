import { z } from 'zod'
import { DEPARTMENTS } from '../../constants/roles.js'
import { ENROLLMENT_STATUS, PACKAGE_UNIT } from './package.model.js'

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

const packageBody = z.object({
  department: z.enum(DEPARTMENTS),
  name: z.string().trim().min(2).max(120),
  description: z.string().trim().max(1000).optional(),
  unit: z.enum(Object.values(PACKAGE_UNIT)).optional(),
  sessionCount: z.number().int().min(1).max(100).optional(),
  pulseCount: z.number().int().min(1).max(1000000).optional(),
  price: z.number().min(0),
  validityDays: z.number().int().min(1).max(1100).optional(),
  validityMonths: z.number().int().min(1).max(36).optional(),
  serviceIds: z.array(z.string().regex(/^[a-f\d]{24}$/i)).max(50).transform((ids) => [...new Set(ids)]).optional(),
  active: z.boolean().optional(),
})

export const createPackageSchema = z.object({
  body: packageBody.superRefine((value, ctx) => {
    if (!value.validityDays && !value.validityMonths) {
      ctx.addIssue({ code: 'custom', message: 'Set how long the package lasts', path: ['validityMonths'] })
    }
    if ((value.unit ?? PACKAGE_UNIT.SESSIONS) === PACKAGE_UNIT.PULSES) {
      if (!value.pulseCount) ctx.addIssue({ code: 'custom', message: 'Set the number of pulses', path: ['pulseCount'] })
    } else if (!value.sessionCount) {
      ctx.addIssue({ code: 'custom', message: 'Set the number of sessions', path: ['sessionCount'] })
    }
  }),
})

export const updatePackageSchema = z.object({
  params: z.object({ packageId: z.string().min(1) }),
  body: packageBody.partial(),
})

export const packageIdSchema = z.object({
  params: z.object({ packageId: z.string().min(1) }),
})

export const listPackagesSchema = z.object({
  query: z.object({
    page: z.string().optional(),
    limit: z.string().optional(),
    department: z.enum(DEPARTMENTS).optional(),
  }),
})

export const createEnrollmentSchema = z.object({
  body: z.object({
    packageId: z.string().min(1),
    patientId: z.string().min(1),
    purchasedOn: date,
  }),
})

export const listEnrollmentsSchema = z.object({
  query: z.object({
    page: z.string().optional(),
    limit: z.string().optional(),
    patientId: z.string().optional(),
    status: z.enum(Object.values(ENROLLMENT_STATUS)).optional(),
  }),
})

export const enrollmentIdSchema = z.object({
  params: z.object({ enrollmentId: z.string().min(1) }),
})
