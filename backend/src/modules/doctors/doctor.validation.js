import { z } from 'zod'
import { DEPARTMENTS } from '../../constants/roles.js'
import { DOCTOR_IMPORT_FIELDS, MAX_DOCTOR_IMPORT_ROWS } from './doctor-import.js'

const workingHour = z.object({
  day: z.number().int().min(0).max(6),
  enabled: z.boolean(),
  start: z.string().regex(/^\d{2}:\d{2}$/),
  end: z.string().regex(/^\d{2}:\d{2}$/),
})

const doctorBody = z.object({
  firstName: z.string().trim().min(2).max(80),
  lastName: z.string().trim().min(2).max(80),
  nameAr: z.string().trim().max(120).optional(),
  specialtyId: z.string().min(1).optional(),
  specialtyIds: z.array(z.string().min(1)).min(1).max(10).optional(),
  email: z.string().trim().email(),
  phone: z.string().trim().min(8).max(30),
  status: z.enum(['active', 'on-leave']).optional(),
  yearsExperience: z.number().int().min(0).max(80).optional(),
  bio: z.string().trim().max(2000).optional(),
  serviceIds: z.array(z.string().min(1)).optional(),
  workingHours: z.array(workingHour).length(7).optional(),
  byArrival: z.boolean().optional(),
})

export const createDoctorSchema = z.object({
  body: doctorBody
    .extend({ serviceIds: z.array(z.string().min(1)).default([]) })
    .refine((body) => body.specialtyId || body.specialtyIds?.length, {
      path: ['specialtyIds'],
      message: 'Choose at least one specialty',
    }),
})

// Spreadsheet cells arrive as raw text; doctor-import.js reads and cleans them.
const importCell = z.string().max(2000).optional()

export const importDoctorsSchema = z.object({
  body: z.object({
    dryRun: z.boolean().optional(),
    rows: z
      .array(
        z.object({
          line: z.number().int().min(1),
          ...Object.fromEntries(DOCTOR_IMPORT_FIELDS.map((field) => [field, importCell])),
        }),
      )
      .min(1)
      .max(MAX_DOCTOR_IMPORT_ROWS),
  }),
})

export const updateDoctorSchema = z.object({
  params: z.object({ doctorId: z.string().min(1) }),
  body: doctorBody.partial(),
})

export const doctorIdSchema = z.object({
  params: z.object({ doctorId: z.string().min(1) }),
})

export const listDoctorsSchema = z.object({
  query: z.object({
    page: z.string().optional(),
    limit: z.string().optional(),
    search: z.string().optional(),
    specialtyId: z.string().optional(),
    department: z.enum(DEPARTMENTS).optional(),
    status: z.enum(['active', 'on-leave', 'all']).optional(),
  }),
})
