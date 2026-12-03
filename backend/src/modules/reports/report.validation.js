import { z } from 'zod'
import { REPORT_RANGES } from './report.service.js'

export const summarySchema = z.object({
  query: z.object({
    range: z.enum(Object.keys(REPORT_RANGES)).optional(),
  }),
})
