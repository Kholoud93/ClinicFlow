import { z } from 'zod'
import { MAX_RECORD_IMPORT_ROWS, MAX_RECORD_TEXT } from './record-import.service.js'
import { MENTAL_STATUS_FIELDS, ORGANIC_HISTORY_FIELDS, RECORD_STATUS, RECORD_TYPE, RISK_LEVELS } from './medical-record.model.js'

const mentalStatus = z.object(
  Object.fromEntries(MENTAL_STATUS_FIELDS.map((field) => [field, z.string().trim().max(1000).optional()])),
)

const organicHistory = z.object(
  Object.fromEntries(ORGANIC_HISTORY_FIELDS.map((field) => [field, z.string().trim().max(1000).optional()])),
)

const risk = z.object({
  suicide: z.enum(RISK_LEVELS).optional(),
  selfHarm: z.enum(RISK_LEVELS).optional(),
  harmToOthers: z.enum(RISK_LEVELS).optional(),
  notes: z.string().trim().max(2000).optional(),
})

const session = z.object({
  modality: z.string().trim().max(120).optional(),
  interventions: z.string().trim().max(5000).optional(),
  response: z.string().trim().max(5000).optional(),
  homework: z.string().trim().max(2000).optional(),
})

export const createRecordSchema = z.object({
  body: z.object({
    patientId: z.string().min(1),
    // Optional: the note is always written under the signed-in clinician.
    doctorId: z.string().min(1).optional(),
    appointmentId: z.string().min(1).optional(),
    type: z.enum(Object.values(RECORD_TYPE)).optional(),
    date: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    reason: z.string().trim().max(500).optional(),
    complaintInformant: z.string().trim().max(5000).optional(),
    historyOfPresentIllness: z.string().trim().max(5000).optional(),
    organicHistory: organicHistory.optional(),
    differentialDiagnosis: z.string().trim().max(5000).optional(),
    mentalStatus: mentalStatus.optional(),
    risk: risk.optional(),
    session: session.optional(),
    patientPackageId: z.string().min(1).optional(),
    diagnosis: z.string().trim().min(2).max(500).optional(),
    diagnosisCode: z.string().trim().max(40).optional(),
    notes: z.string().trim().max(5000).optional(),
    privateNotes: z.string().trim().max(10000).optional(),
    treatment: z.string().trim().max(2000).optional(),
    bloodPressure: z.string().trim().max(20).optional(),
    heartRate: z.number().int().min(20).max(250).nullable().optional(),
    temperature: z.number().min(30).max(45).nullable().optional(),
  }),
})

export const updateRecordSchema = z.object({
  params: z.object({ recordId: z.string().min(1) }),
  body: createRecordSchema.shape.body.partial(),
})

export const recordIdSchema = z.object({
  params: z.object({ recordId: z.string().min(1) }),
})

export const listRecordsSchema = z.object({
  query: z.object({
    page: z.string().optional(),
    limit: z.string().optional(),
    patientId: z.string().optional(),
    doctorId: z.string().optional(),
    search: z.string().max(100).optional(),
    type: z.enum(Object.values(RECORD_TYPE)).optional(),
    status: z.enum(Object.values(RECORD_STATUS)).optional(),
  }),
})

export const addendumSchema = z.object({
  params: z.object({ recordId: z.string().min(1) }),
  body: z.object({ text: z.string().trim().min(2).max(5000) }),
})

export const importRecordsSchema = z.object({
  body: z.object({
    dryRun: z.boolean().optional(),
    authors: z
      .array(z.object({ name: z.string().max(120), doctorId: z.string().regex(/^[a-f\d]{24}$/i).nullable() }))
      .max(100)
      .optional(),
    rows: z
      .array(
        z.object({
          line: z.number().int().min(1),
          fileNumber: z.string().max(40).optional(),
          phone: z.string().max(40).optional(),
          patientName: z.string().max(200).optional(),
          date: z.string().max(40).optional(),
          author: z.string().max(120).optional(),
          text: z.string().max(MAX_RECORD_TEXT).optional(),
        }),
      )
      .min(1)
      .max(MAX_RECORD_IMPORT_ROWS),
  }),
})
