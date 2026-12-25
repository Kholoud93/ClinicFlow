import { z } from 'zod'
import { APPLICATION_STATUSES } from './job-application.model.js'

const objectId = z.string().regex(/^[a-f\d]{24}$/i)

// The CV is the request body; the applicant's details travel in the query string.
export const applySchema = z.object({
  params: z.object({ slug: z.string().min(1) }),
  query: z.object({
    fullName: z.string().trim().min(2).max(120),
    phone: z.string().trim().min(8).max(30),
    email: z.string().trim().email().max(200).or(z.literal('')).optional(),
    position: z.string().trim().min(2).max(120),
    message: z.string().trim().max(1000).optional(),
    fileName: z.string().trim().max(200).optional(),
  }),
})

export const applicationIdSchema = z.object({
  params: z.object({ applicationId: objectId }),
})

export const applicationStatusSchema = z.object({
  params: z.object({ applicationId: objectId }),
  body: z.object({ status: z.enum(APPLICATION_STATUSES) }),
})
