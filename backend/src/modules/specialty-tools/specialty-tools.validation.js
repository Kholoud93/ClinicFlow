import { z } from 'zod'
import { ENTRY_TOOLS, PHOTO_STAGES, TOOTH_STATUSES } from './specialty-tools.constants.js'

const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const objectId = z.string().regex(/^[a-f\d]{24}$/i)

export const patientQuerySchema = z.object({
  query: z.object({ patientId: objectId }),
})

export const setToothSchema = z.object({
  params: z.object({ patientId: objectId, tooth: z.coerce.number().int() }),
  body: z.object({
    status: z.enum(['', ...TOOTH_STATUSES]).default(''),
    note: z.string().trim().max(500).default(''),
  }),
})

// The image is the request body; what it shows travels in the query string.
export const addPhotoSchema = z.object({
  query: z.object({
    patientId: objectId,
    stage: z.enum(PHOTO_STAGES),
    takenOn: day,
    area: z.string().trim().max(80).optional(),
    notes: z.string().trim().max(500).optional(),
  }),
})

export const photoIdSchema = z.object({
  params: z.object({ photoId: objectId }),
})

const measure = (max) => z.number().positive().max(max).nullable().optional()

export const addGrowthSchema = z.object({
  body: z.object({
    patientId: objectId,
    takenOn: day,
    weightKg: measure(250),
    heightCm: measure(250),
    headCm: measure(80),
    notes: z.string().trim().max(500).optional(),
  }),
})

export const growthIdSchema = z.object({
  params: z.object({ entryId: objectId }),
})

export const listEntriesSchema = z.object({
  query: z.object({ tool: z.enum(ENTRY_TOOLS), patientId: objectId }),
})

export const addEntrySchema = z.object({
  body: z.object({
    tool: z.enum(ENTRY_TOOLS),
    kind: z.string().min(1).max(40),
    patientId: objectId,
    takenOn: day,
    parentId: objectId.optional(),
    data: z.record(z.string(), z.unknown()).default({}),
  }),
})

export const updateEntrySchema = z.object({
  params: z.object({ entryId: objectId }),
  body: z.object({
    takenOn: day.optional(),
    data: z.record(z.string(), z.unknown()),
  }),
})

export const entryIdSchema = z.object({
  params: z.object({ entryId: objectId }),
})
