import { z } from 'zod'
import { FILE_CATEGORIES } from './patient-file.constants.js'

const objectId = z.string().regex(/^[a-f\d]{24}$/i)
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

export const listFilesSchema = z.object({
  query: z.object({ patientId: objectId }),
})

// The file is the request body; what it is travels in the query string.
export const addFileSchema = z.object({
  query: z.object({
    patientId: objectId,
    category: z.enum(FILE_CATEGORIES),
    title: z.string().trim().min(1).max(120),
    documentDate: day,
    notes: z.string().trim().max(500).optional(),
    fileName: z.string().trim().max(200).optional(),
  }),
})

export const fileIdSchema = z.object({
  params: z.object({ fileId: objectId }),
})
