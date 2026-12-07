import type { Invoice, InvoiceStatus, Payment } from '../types/billing.types.ts'
import { parseDateOnly } from './formatDate.ts'

/** The items' sum, before any discount. */
export function invoiceSubtotal(invoice: Pick<Invoice, 'items'>): number {
  return invoice.items.reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
}

/** What the patient owes in all: the items' sum less the discount. */
export function invoiceTotal(invoice: Pick<Invoice, 'items' | 'discount'>): number {
  const subtotal = invoiceSubtotal(invoice)
  return subtotal - Math.min(invoice.discount ?? 0, subtotal)
}

/** Money received on an invoice, after refunds. */
export function amountPaid(invoiceId: string, payments: Payment[]): number {
  return payments
    .filter((payment) => payment.invoiceId === invoiceId)
    .reduce((sum, payment) => sum + (payment.kind === 'refund' ? -payment.amount : payment.amount), 0)
}

/** How much of a payment can still be given back. */
export function refundable(payment: Payment, payments: Payment[]): number {
  const refunded = payments.filter((item) => item.refundOf === payment.id).reduce((sum, item) => sum + item.amount, 0)
  return Math.max(payment.amount - refunded, 0)
}

/** What the patient paid, leaving out the contract's settlement. */
export function patientPaid(invoiceId: string, payments: Payment[]): number {
  return amountPaid(invoiceId, payments.filter((payment) => payment.method !== 'contract'))
}

/** What the patient still owes. On a contract invoice that is their share only; the rest is claimed. */
export function invoiceBalance(invoice: Invoice, payments: Payment[]): number {
  if (invoice.voided) return 0
  return Math.max(invoiceTotal(invoice) - (invoice.contractShare ?? 0) - patientPaid(invoice.id, payments), 0)
}

/** What is still to come from the contract on an invoice. */
export function contractBalance(invoice: Invoice, payments: Payment[]): number {
  if (invoice.voided || !invoice.contractId) return 0
  return Math.max((invoice.contractShare ?? 0) - (amountPaid(invoice.id, payments) - patientPaid(invoice.id, payments)), 0)
}

export function invoiceStatus(invoice: Invoice, payments: Payment[], today = new Date()): InvoiceStatus {
  if (invoice.voided) {
    return 'cancelled'
  }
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
