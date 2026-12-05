import mongoose from 'mongoose'
import { PAYMENT_METHODS } from '../../constants/roles.js'

export const EXPENSE_CATEGORIES = ['rent', 'salaries', 'utilities', 'supplies', 'marketing', 'maintenance', 'fees', 'other']

const expenseSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true, index: true },
    category: { type: String, enum: EXPENSE_CATEGORIES, required: true },
    description: { type: String, required: true, trim: true },
    amount: { type: Number, required: true, min: 0.01 },
    method: { type: String, enum: PAYMENT_METHODS, default: 'cash' },
    paidOn: { type: String, required: true },
    notes: { type: String, default: '', trim: true },
  },
  { timestamps: true },
)

expenseSchema.index({ clinicId: 1, paidOn: -1 })

expenseSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    clinicId: this.clinicId.toString(),
    category: this.category,
    description: this.description,
    amount: this.amount,
    method: this.method,
    paidOn: this.paidOn,
    notes: this.notes,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  }
}

export const Expense = mongoose.model('Expense', expenseSchema)
