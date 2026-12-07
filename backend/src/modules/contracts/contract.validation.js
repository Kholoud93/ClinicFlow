import { z } from 'zod'
import { CLAIM_STATUSES } from '../invoices/invoice.model.js'
import { CONTRACT_KINDS } from './contract.model.js'

const date = z.string().regex(/^\d{4}-\d{2}-\d{2}$/)
const id = z.string().regex(/^[a-f\d]{24}$/i)
const ids = z.array(id).max(200).transform((list) => [...new Set(list)])

export const createContractSchema = z.object({
  body: z.object({
    name: z.string().trim().min(2).max(120),
    kind: z.enum(CONTRACT_KINDS).optional(),
    contactName: z.string().trim().max(120).optional(),
    phone: z.string().trim().max(40).optional(),
    email: z.union([z.string().trim().email().max(160), z.literal('')]).optional(),
    coveragePercent: z.number().min(0).max(100),
    maxPerVisit: z.number().min(0).optional(),
    doctorIds: ids.optional(),
    serviceIds: ids.optional(),
    surgeryDoctorIds: ids.optional(),
    requiresApproval: z.boolean().optional(),
    validFrom: z.union([date, z.literal('')]).optional(),
    validTo: z.union([date, z.literal('')]).optional(),
    notes: z.string().trim().max(2000).optional(),
    active: z.boolean().optional(),
  }),
})

export const updateContractSchema = z.object({
  params: z.object({ contractId: id }),
  body: createContractSchema.shape.body.partial(),
})

export const contractIdSchema = z.object({
  params: z.object({ contractId: id }),
})

export const coverageSchema = z.object({
  params: z.object({ contractId: id }),
  query: z.object({ doctorId: id, serviceId: id, date }),
})

export const listClaimsSchema = z.object({
  query: z.object({
    contractId: id.optional(),
    status: z.enum(CLAIM_STATUSES).optional(),
    from: date.optional(),
    to: date.optional(),
  }),
})

export const submitClaimsSchema = z.object({
  body: z.object({ invoiceIds: ids.pipe(z.array(id).min(1)), submittedOn: date }),
})

export const payClaimsSchema = z.object({
  body: z.object({ invoiceIds: ids.pipe(z.array(id).min(1)), paidOn: date, note: z.string().trim().max(500).optional() }),
})

export const rejectClaimSchema = z.object({
  params: z.object({ invoiceId: id }),
  body: z.object({ note: z.string().trim().min(2).max(500), rejectedOn: date }),
})

export const claimIdSchema = z.object({
  params: z.object({ invoiceId: id }),
})
