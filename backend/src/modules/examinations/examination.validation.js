import { z } from 'zod'

const objectId = z.string().regex(/^[a-f\d]{24}$/i)
const day = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)

export const MAX_EXAM_IMPORT_ROWS = 300

export const sectionsSchema = z
  .array(
    z.object({
      title: z.string().trim().min(1).max(200),
      text: z.string().trim().max(20_000).optional().default(''),
      fields: z
        .array(z.object({ label: z.string().trim().min(1).max(200), value: z.string().trim().max(5_000).optional().default('') }))
        .max(40)
        .optional()
        .default([]),
    }),
  )
  .max(40)

const body = z.object({
  date: day,
  sections: sectionsSchema,
})

export const listExaminationsSchema = z.object({
  query: z.object({ patientId: objectId }),
})

export const createExaminationSchema = z.object({
  body: body.extend({ patientId: objectId }),
})

export const updateExaminationSchema = z.object({
  params: z.object({ examinationId: objectId }),
  body,
})

export const examinationIdSchema = z.object({
  params: z.object({ examinationId: objectId }),
})

export const importExaminationsSchema = z.object({
  body: z.object({
    dryRun: z.boolean().optional(),
    authors: z
      .array(z.object({ name: z.string().max(120), doctorId: objectId.nullable() }))
      .max(100)
      .optional(),
    rows: z
      .array(
        z.object({
          line: z.number().int().min(1),
          sourceId: z.string().trim().max(80).optional(),
          fileNumber: z.string().max(40).optional(),
          phone: z.string().max(40).optional(),
          patientName: z.string().max(200).optional(),
          date: z.string().max(40).optional(),
          author: z.string().max(120).optional(),
          sections: sectionsSchema,
        }),
      )
      .min(1)
      .max(MAX_EXAM_IMPORT_ROWS),
  }),
})
