import { z } from 'zod'
import { APPOINTMENT_STATUS, BOOKING_SOURCE } from '../../constants/roles.js'

export const createAppointmentSchema = z.object({
  body: z.object({
    patientId: z.string().min(1),
    doctorId: z.string().min(1),
    specialtyId: z.string().min(1),
    serviceId: z.string().min(1),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    startTime: z.string().regex(/^\d{2}:\d{2}$/),
    notes: z.string().trim().max(2000).optional(),
    status: z.enum(Object.values(APPOINTMENT_STATUS)).optional(),
    source: z.enum(Object.values(BOOKING_SOURCE)).optional(),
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
  }),
})

export const appointmentIdSchema = z.object({
  params: z.object({ appointmentId: z.string().min(1) }),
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
  }),
})

export const availabilitySchema = z.object({
  query: z.object({
    doctorId: z.string().min(1),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    serviceId: z.string().optional(),
  }),
})
