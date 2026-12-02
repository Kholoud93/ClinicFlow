import { z } from 'zod'
import { AUDIT_ACTIONS } from './audit-log.model.js'

const objectId = z.string().regex(/^[a-f\d]{24}$/i)
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

export const listAuditLogsSchema = z.object({
  query: z.object({
    page: z.string().optional(),
    limit: z.string().optional(),
    patientId: objectId.optional(),
    userId: objectId.optional(),
    action: z.enum(AUDIT_ACTIONS).optional(),
    from: day.optional(),
    to: day.optional(),
  }),
})
