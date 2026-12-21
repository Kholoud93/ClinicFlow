import mongoose from 'mongoose'

/**
 * One count of the front-desk drawer at the end of a shift. The figures are
 * kept as they were at closing, so later edits to payments never change a
 * closed shift. The next shift starts where this one ended.
 */
const cashClosingSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true },
    closedBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    closedByName: { type: String, default: '' },
    from: { type: Date, required: true },
    to: { type: Date, required: true },
    // Cash that should be in the drawer: taken in, less what was given back.
    expectedCash: { type: Number, required: true },
    countedCash: { type: Number, required: true, min: 0 },
    difference: { type: Number, required: true },
    // Net amount per method (cash, card, InstaPay...), for the record.
    byMethod: { type: Map, of: Number, default: {} },
    // The same for dollars, counted apart: never part of the expected cash in pounds.
    byMethodUsd: { type: Map, of: Number, default: {} },
    movements: { type: Number, default: 0 },
    notes: { type: String, default: '', trim: true },
  },
  { timestamps: true },
)

cashClosingSchema.index({ clinicId: 1, to: -1 })

cashClosingSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    closedBy: this.closedBy.toString(),
    closedByName: this.closedByName,
    from: this.from,
    to: this.to,
    expectedCash: this.expectedCash,
    countedCash: this.countedCash,
    difference: this.difference,
    byMethod: Object.fromEntries(this.byMethod ?? []),
    byMethodUsd: Object.fromEntries(this.byMethodUsd ?? []),
    movements: this.movements,
    notes: this.notes,
    createdAt: this.createdAt,
  }
}

export const CashClosing = mongoose.model('CashClosing', cashClosingSchema)
