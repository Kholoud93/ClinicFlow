import { z } from 'zod'
import { CLINIC_ROLE, MEMBERSHIP_STATUS } from '../../constants/roles.js'

const staffRoles = [
  CLINIC_ROLE.ADMIN,
  CLINIC_ROLE.DOCTOR,
  CLINIC_ROLE.PSYCHIATRIST,
  CLINIC_ROLE.THERAPIST,
  CLINIC_ROLE.RECEPTIONIST,
  CLINIC_ROLE.ACCOUNTANT,
]

export const listStaffSchema = z.object({
  query: z.object({
    search: z.string().optional(),
  }).passthrough(),
})

export const createStaffSchema = z.object({
  body: z.object({
    fullName: z.string().trim().min(2).max(160),
    email: z.string().trim().email(),
    phone: z.string().trim().min(8).max(30),
    role: z.enum(staffRoles),
    status: z.enum(Object.values(MEMBERSHIP_STATUS)).optional(),
    password: z.string().min(8).max(128).optional(),
  }),
})

export const updateStaffSchema = z.object({
  params: z.object({
    membershipId: z.string().min(1),
  }),
  body: z.object({
    fullName: z.string().trim().min(2).max(160).optional(),
    phone: z.string().trim().min(8).max(30).optional(),
    role: z.enum([...staffRoles, CLINIC_ROLE.OWNER]).optional(),
    status: z.enum(Object.values(MEMBERSHIP_STATUS)).optional(),
  }),
})

export const staffIdSchema = z.object({
  params: z.object({
    membershipId: z.string().min(1),
  }),
})
