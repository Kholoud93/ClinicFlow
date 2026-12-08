import { ApiError } from '../../utils/api-error.js'
import { balanceLock, withLocks } from '../../utils/lock.js'
import { Invoice } from '../invoices/invoice.model.js'
import { Patient } from '../patients/patient.model.js'
import { CreditEntry } from './credit.model.js'
import { Payment } from './payment.model.js'

const EPSILON = 0.005

async function assertPatient(clinicId, patientId) {
  const exists = await Patient.exists({ _id: patientId, clinicId })
  if (!exists) {
    throw new ApiError(404, 'Patient not found')
  }
}

/** Invoice payments and refunds that moved money out of or back into the balance. */
async function balanceMovements(clinicId, patientId) {
  const invoices = await Invoice.find({ clinicId, patientId }).select('_id number')
  if (!invoices.length) return { payments: [], numbers: new Map() }
  const numbers = new Map(invoices.map((item) => [item._id.toString(), item.number]))
  const payments = await Payment.find({ clinicId, method: 'balance', invoiceId: { $in: invoices.map((item) => item._id) } })
  return { payments, numbers }
}

/** What the patient has left on account: deposits and refunds in, withdrawals and invoice payments out. */
export async function balanceOf(clinicId, patientId) {
  const [entries, { payments }] = await Promise.all([
    CreditEntry.find({ clinicId, patientId }),
    balanceMovements(clinicId, patientId),
  ])
  const fromEntries = entries.reduce((sum, item) => sum + (item.kind === 'deposit' ? item.amount : -item.amount), 0)
  const fromPayments = payments.reduce((sum, item) => sum + (item.kind === 'refund' ? item.amount : -item.amount), 0)
  return Math.round((fromEntries + fromPayments) * 100) / 100
}

export async function assertBalanceCovers(clinicId, patientId, amount) {
  if (amount > (await balanceOf(clinicId, patientId)) + EPSILON) {
    throw new ApiError(409, 'The patient balance is not enough')
  }
}

export async function getBalance(clinicId, patientId) {
  await assertPatient(clinicId, patientId)
  const [entries, { payments, numbers }] = await Promise.all([
    CreditEntry.find({ clinicId, patientId }),
    balanceMovements(clinicId, patientId),
  ])
  const history = [
    ...entries.map((item) => ({ ...item.toSafeObject(), invoiceId: null, invoiceNumber: null })),
    ...payments.map((item) => ({
      id: item._id.toString(),
      patientId: String(patientId),
      kind: item.kind === 'refund' ? 'refund' : 'use',
      amount: item.amount,
      method: 'balance',
      date: item.paidOn,
      notes: item.notes,
      createdAt: item.createdAt,
      invoiceId: item.invoiceId.toString(),
      invoiceNumber: numbers.get(item.invoiceId.toString()) ?? null,
    })),
  ].sort((a, b) => (a.date === b.date ? new Date(b.createdAt) - new Date(a.createdAt) : b.date.localeCompare(a.date)))

  return { balance: await balanceOf(clinicId, patientId), history }
}

export async function addDeposit(clinicId, patientId, input) {
  await assertPatient(clinicId, patientId)
  const entry = await CreditEntry.create({ clinicId, patientId, kind: 'deposit', ...input, notes: input.notes || '' })
  return entry.toSafeObject()
}

/** Hands deposited money back to the patient. */
export async function withdraw(clinicId, patientId, input) {
  await assertPatient(clinicId, patientId)
  // Checked and written under the balance lock, so two withdrawals can't both pass.
  return withLocks([balanceLock(clinicId, patientId)], async () => {
    await assertBalanceCovers(clinicId, patientId, input.amount)
    const entry = await CreditEntry.create({ clinicId, patientId, kind: 'withdraw', ...input, notes: input.notes || '' })
    return entry.toSafeObject()
  })
}
