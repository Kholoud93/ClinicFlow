import { z } from 'zod'
import { REPORT_RANGES } from './report.service.js'

export const daySummarySchema = z.object({
  query: z.object({
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
  }),
})

export const summarySchema = z.object({
  query: z.object({
    range: z.enum(Object.keys(REPORT_RANGES)).optional(),
  }),
})
