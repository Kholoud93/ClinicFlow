import { SPECIALTY_TOOLS } from '../specialty-tools/specialty-tools.constants.js'
import { z } from 'zod'
import { EDITABLE_ROLES, PERMISSIONS } from '../../constants/permissions.js'
import { CLINIC_TYPES } from '../../constants/clinic-types.js'
import { CLINIC_STATUS } from '../../constants/roles.js'

const workingHour = z.object({
  day: z.number().int().min(0).max(6),
  enabled: z.boolean(),
  start: z.string().regex(/^\d{2}:\d{2}$/),
  end: z.string().regex(/^\d{2}:\d{2}$/),
})

export const createClinicSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(160),
    slug: z.string().trim().min(2).max(80).regex(/^[a-z0-9]+(?:-[a-z0-9]+)*$/),
    type: z.enum(CLINIC_TYPES).optional(),
    description: z.string().trim().max(2000).optional(),
    phone: z.string().trim().min(8).max(30),
    email: z.string().trim().email(),
    address: z.string().trim().min(3).max(200),
    city: z.string().trim().min(2).max(100),
    country: z.literal('Egypt'),
    timezone: z.string().trim().min(2).max(80).optional(),
    workingHours: z.array(workingHour).length(7).optional(),
  }),
})

export const updateClinicSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(160).optional(),
    nameAr: z.string().trim().max(160).optional(),
    description: z.string().trim().max(2000).optional(),
    phone: z.string().trim().min(8).max(30).optional(),
    email: z.string().trim().email().optional(),
    address: z.string().trim().min(3).max(200).optional(),
    city: z.string().trim().min(2).max(100).optional(),
    country: z.literal('Egypt').optional(),
    timezone: z.string().trim().min(2).max(80).optional(),
    logo: z.string().trim().max(500).optional(),
    workingHours: z.array(workingHour).length(7).optional(),
    applyHoursToDoctors: z.boolean().optional(),
    reminders: z
      .object({
        enabled: z.boolean(),
        hoursBefore: z.number().int().min(1).max(72),
        cancellationEmail: z.boolean().optional(),
      })
      .optional(),
    specialtyTools: z.array(z.enum(SPECIALTY_TOOLS)).max(20).transform((tools) => [...new Set(tools)]).optional(),
  }),
})

export const clinicIdParamSchema = z.object({
  params: z.object({
    clinicId: z.string().min(1),
  }),
})

export const clinicSlugParamSchema = z.object({
  params: z.object({
    slug: z.string().min(1),
  }),
})

export const platformStatusSchema = z.object({
  params: z.object({
    clinicId: z.string().min(1),
  }),
  body: z.object({
    status: z.enum(Object.values(CLINIC_STATUS)),
  }),
})

export const rolePermissionsSchema = z.object({
  params: z.object({ role: z.enum(EDITABLE_ROLES) }),
  body: z.object({
    // null puts the role back to its default access.
    permissions: z.array(z.enum(PERMISSIONS)).max(PERMISSIONS.length).nullable(),
  }),
})
