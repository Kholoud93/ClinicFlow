import type { Invoice, InvoiceStatus, Payment } from '../types/billing.types.ts'
import { parseDateOnly } from './formatDate.ts'

export function invoiceTotal(invoice: Invoice): number {
  return invoice.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
}

export function amountPaid(invoiceId: string, payments: Payment[]): number {
  return payments
    .filter((payment) => payment.invoiceId === invoiceId)
    .reduce((sum, payment) => sum + payment.amount, 0)
}

export function invoiceBalance(invoice: Invoice, payments: Payment[]): number {
  return Math.max(invoiceTotal(invoice) - amountPaid(invoice.id, payments), 0)
}

export function invoiceStatus(invoice: Invoice, payments: Payment[], today = new Date()): InvoiceStatus {
  const total = invoiceTotal(invoice)
  const paid = amountPaid(invoice.id, payments)

  if (paid >= total && total > 0) {
    return 'paid'
  }

  if (paid > 0) {
    return 'partial'
  }

  if (parseDateOnly(invoice.dueOn).getTime() < new Date(today.getFullYear(), today.getMonth(), today.getDate()).getTime()) {
    return 'overdue'
  }

  return 'unpaid'
}
