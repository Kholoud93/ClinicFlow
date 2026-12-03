import { z } from 'zod'

const email = z.string().trim().email()
const password = z.string().min(8).max(72)

export const registerSchema = z.object({
  body: z.object({
    fullName: z.string().trim().min(2).max(120),
    email,
    phone: z.string().trim().min(8).max(30),
    password,
  }),
})

export const loginSchema = z.object({
  body: z.object({
    email,
    password: z.string().min(1),
  }),
})

export const selectClinicSchema = z.object({
  body: z.object({
    clinicId: z.string().min(1),
  }),
})

export const forgotPasswordSchema = z.object({
  body: z.object({ email }),
})

export const resetPasswordSchema = z.object({
  body: z.object({
    token: z.string().regex(/^[a-f\d]{64}$/i),
    password,
  }),
})

export const updateProfileSchema = z.object({
  body: z.object({
    fullName: z.string().trim().min(2).max(120),
  }),
})

export const changePasswordSchema = z.object({
  body: z.object({
    currentPassword: z.string().min(1),
    newPassword: password,
  }),
})
