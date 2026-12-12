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

export const invitationSchema = z.object({
  params: z.object({ membershipId: z.string().regex(/^[a-f\d]{24}$/i, 'Invitation not found') }),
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

export const profilePhotoSchema = z.object({
  body: z.object({ dataUrl: z.string().max(450_000) }),
})

export const updateProfileSchema = z.object({
  body: z.object({
    fullName: z.string().trim().min(2).max(120),
  }),
})

// The device's push address, so it stops getting notices once logged out.
export const logoutSchema = z.object({
  body: z.object({ endpoint: z.string().url().max(2000).optional() }).optional(),
})

export const changePasswordSchema = z.object({
  body: z.object({
    currentPassword: z.string().min(1),
    newPassword: password,
  }),
})

const code = z.string().trim().min(6).max(20)

export const twoFactorLoginSchema = z.object({
  body: z.object({ challengeToken: z.string().min(10), code }),
})

export const twoFactorCodeSchema = z.object({
  body: z.object({ code }),
})

export const disableTwoFactorSchema = z.object({
  body: z.object({ password: z.string().min(1), code }),
})
