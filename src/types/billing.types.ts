export const paymentMethods = ['cash', 'card', 'transfer', 'instapay', 'wallet'] as const
export type PaymentMethod = (typeof paymentMethods)[number]

export type InvoiceStatus = 'paid' | 'partial' | 'unpaid' | 'overdue'

export type InvoiceItem = {
  descriptionKey: string
  description: string
  quantity: number
  unitPrice: number
}

export type Invoice = {
  id: string
  clinicId: string
  patientId: string
  appointmentId: string | null
  number: string
  issuedOn: string
  dueOn: string
  items: InvoiceItem[]
}

export type InvoiceFormValues = {
  patientId: string
  issuedOn: string
  dueOn: string
  items: InvoiceItem[]
}

export type Payment = {
  id: string
  clinicId: string
  invoiceId: string
  amount: number
  method: PaymentMethod
  paidOn: string
}

export type PaymentFormValues = {
  invoiceId: string
  amount: number
  method: PaymentMethod
  paidOn: string
}

/** A completed session that is neither invoiced nor covered by a package. */
export type UnbilledSession = {
  appointmentId: string
  patientId: string
  doctorId: string
  serviceId: string
  serviceName: string
  price: number
  date: string
  time: string
}
