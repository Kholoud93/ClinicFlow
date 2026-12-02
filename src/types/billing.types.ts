export type PaymentMethod = 'cash' | 'card' | 'transfer'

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
