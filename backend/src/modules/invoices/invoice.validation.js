import { z } from 'zod'
import { CURRENCIES, INVOICE_STATUS } from '../../constants/roles.js'

const item = z.object({
  description: z.string().trim().min(1).max(200),
  quantity: z.number().int().min(1),
  unitPrice: z.number().min(0),
})

export const createInvoiceSchema = z.object({
  body: z.object({
    patientId: z.string().min(1),
    appointmentId: z.string().min(1).optional(),
    // Generated (INV-<year>-0001) when left out.
    number: z.string().trim().min(2).max(40).optional(),
    issuedOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    dueOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
    status: z.enum(Object.values(INVOICE_STATUS)).optional(),
    items: z.array(item).min(1),
    discount: z.number().min(0).optional(),
    // A visit's invoice takes its service's currency; this is for invoices not tied to one.
    currency: z.enum(CURRENCIES).optional(),
  }),
})

export const voidInvoiceSchema = z.object({
  params: z.object({ invoiceId: z.string().min(1) }),
  body: z.object({ reason: z.string().trim().min(2).max(500) }),
})

export const updateInvoiceSchema = z.object({
  params: z.object({ invoiceId: z.string().min(1) }),
  body: z.object({
    status: z.enum(Object.values(INVOICE_STATUS)).optional(),
    dueOn: z.string().regex(/^\d{4}-\d{2}-\d{2}$/).optional(),
    items: z.array(item).min(1).optional(),
    discount: z.number().min(0).optional(),
    approvalNumber: z.string().trim().max(60).optional(),
  }),
})

export const invoiceIdSchema = z.object({
  params: z.object({ invoiceId: z.string().min(1) }),
})

export const listInvoicesSchema = z.object({
  query: z.object({
    page: z.string().optional(),
    limit: z.string().optional(),
    patientId: z.string().optional(),
    appointmentId: z.string().optional(),
    status: z.string().optional(),
  }),
})

export const invoiceFromAppointmentSchema = z.object({
  body: z.object({ appointmentId: z.string().min(1) }),
})
