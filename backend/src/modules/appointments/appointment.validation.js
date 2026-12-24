import { z } from 'zod'
import { APPOINTMENT_MODE, APPOINTMENT_STATUS, BOOKING_SOURCE, PAYMENT_METHODS, REPEAT_INTERVAL_DAYS, VISIT_TYPES } from '../../constants/roles.js'

const meetingUrl = z
  .string()
  .trim()
  .max(500)
  .refine((value) => value === '' || /^https?:\/\/\S+$/i.test(value), 'Meeting link must start with http:// or https://')

/** A deposit taken at booking; an amount of 0 removes it. */
const deposit = z.object({
  amount: z.number().min(0).max(1_000_000),
  method: z.enum(PAYMENT_METHODS),
})

export const createAppointmentSchema = z.object({
  body: z.object({
    patientId: z.string().min(1),
    // Left out for a test booked without a clinician.
    doctorId: z.string().optional(),
    specialtyId: z.string().min(1),
    serviceId: z.string().min(1),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    startTime: z.string().regex(/^\d{2}:\d{2}$/),
    notes: z.string().trim().max(2000).optional(),
    status: z.enum(Object.values(APPOINTMENT_STATUS)).optional(),
    source: z.enum(Object.values(BOOKING_SOURCE)).optional(),
    mode: z.enum(Object.values(APPOINTMENT_MODE)).optional(),
    // '' = let the server decide (first visit for a new patient, else the service's kind).
    visitType: z.enum(['', ...VISIT_TYPES]).optional(),
    meetingUrl: meetingUrl.optional(),
    payer: z.enum(['cash', 'contract']).optional(),
    contractId: z.union([z.string().regex(/^[a-f\d]{24}$/i), z.literal(''), z.null()]).optional(),
    approvalNumber: z.string().trim().max(60).optional(),
    deposit: deposit.optional(),
  }),
})

export const createSeriesSchema = z.object({
  body: createAppointmentSchema.shape.body.extend({
    repeat: z.object({
      // 'custom': every `interval` days, weeks or months, as the clinician asked.
      every: z.enum([...Object.keys(REPEAT_INTERVAL_DAYS), 'custom']),
      count: z.number().int().min(2).max(12),
      interval: z.number().int().min(1).max(365).optional(),
      unit: z.enum(['day', 'week', 'month']).optional(),
    }).refine((value) => value.every !== 'custom' || (value.interval && value.unit), { message: 'A custom repeat needs its interval and unit' }),
  }),
})

export const updateAppointmentSchema = z.object({
  params: z.object({ appointmentId: z.string().min(1) }),
  body: z.object({
    patientId: z.string().min(1).optional(),
    doctorId: z.string().min(1).optional(),
    specialtyId: z.string().min(1).optional(),
    serviceId: z.string().min(1).optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    startTime: z.string().regex(/^\d{2}:\d{2}$/).optional(),
    notes: z.string().trim().max(2000).optional(),
    status: z.enum(Object.values(APPOINTMENT_STATUS)).optional(),
    mode: z.enum(Object.values(APPOINTMENT_MODE)).optional(),
    // '' = let the server decide (first visit for a new patient, else the service's kind).
    visitType: z.enum(['', ...VISIT_TYPES]).optional(),
    meetingUrl: meetingUrl.optional(),
    payer: z.enum(['cash', 'contract']).optional(),
    contractId: z.union([z.string().regex(/^[a-f\d]{24}$/i), z.literal(''), z.null()]).optional(),
    approvalNumber: z.string().trim().max(60).optional(),
  }),
})

export const depositSchema = z.object({
  params: z.object({ appointmentId: z.string().regex(/^[a-f\d]{24}$/i) }),
  body: deposit,
})

export const cancelAppointmentSchema = z.object({
  params: z.object({ appointmentId: z.string().min(1) }),
  body: z
    .object({
      // 'following' also cancels the later sessions of a recurring series.
      scope: z.enum(['one', 'following']).optional(),
    })
    .optional(),
})

export const appointmentIdSchema = z.object({
  params: z.object({ appointmentId: z.string().min(1) }),
})

export const pulsesSchema = z.object({
  params: z.object({ appointmentId: z.string().min(1) }),
  body: z.object({
    // null clears them.
    pulses: z.number().int().min(0).max(1000000).nullable(),
  }),
})

export const statusSchema = z.object({
  params: z.object({ appointmentId: z.string().min(1) }),
  body: z.object({
    status: z.enum(Object.values(APPOINTMENT_STATUS)),
  }),
})

export const listAppointmentsSchema = z.object({
  query: z.object({
    page: z.string().optional(),
    limit: z.string().optional(),
    doctorId: z.string().optional(),
    patientId: z.string().optional(),
    date: z.string().optional(),
    status: z.string().optional(),
    source: z.enum(Object.values(BOOKING_SOURCE)).optional(),
    seriesId: z.string().optional(),
  }),
})

export const availabilitySchema = z.object({
  query: z.object({
    doctorId: z.string().min(1),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    serviceId: z.string().optional(),
  }),
})

export const followUpSchema = z.object({
  params: z.object({ appointmentId: z.string().min(1) }),
  body: z
    .object({
      followUpOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).or(z.literal('')).optional(),
      contacted: z.literal(true).optional(),
      closed: z.boolean().optional(),
    })
    .refine((body) => Object.keys(body).length > 0, { message: 'Nothing to change' }),
})

export const daySchema = z.object({
  query: z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    doctorId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  }),
})

export const cancelDaySchema = z.object({
  body: z.object({
    doctorId: z.string().regex(/^[a-f\d]{24}$/i),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  }),
})

export const closeAbsencesSchema = z.object({
  body: z.object({ ids: z.array(z.string().regex(/^[a-f\d]{24}$/i)).min(1).max(500) }),
})

export const absencesSchema = z.object({
  query: z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    doctorId: z.string().regex(/^[a-f\d]{24}$/i).optional(),
  }),
})

const importId = z.string().regex(/^[a-f\d]{24}$/i, 'Invalid id')

export const importAppointmentsSchema = z.object({
  body: z.object({
    dryRun: z.boolean().optional(),
    doctors: z
      .array(z.object({ name: z.string().max(120), doctorId: importId.nullable(), serviceId: importId.nullable().optional() }))
      .max(100)
      .optional(),
    rows: z
      .array(
        z.object({
          line: z.number().int().min(1),
          sourceId: z.string().trim().max(80).optional(),
          fileNumber: z.string().max(40).optional(),
          phone: z.string().max(40).optional(),
          patientName: z.string().max(200).optional(),
          doctor: z.string().max(120).optional(),
          date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
          startTime: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/),
          minutes: z.number().int().min(0).max(1440).nullable().optional(),
          status: z.enum([APPOINTMENT_STATUS.PENDING, APPOINTMENT_STATUS.CONFIRMED]).optional(),
        }),
      )
      .min(1)
      .max(300),
  }),
})
