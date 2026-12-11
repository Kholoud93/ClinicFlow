import mongoose from 'mongoose'

/** A drug on a clinic's own list, suggested when writing a prescription. */
const drugSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true, index: true },
    name: { type: String, required: true, trim: true },
    ingredient: { type: String, default: '', trim: true },
    strength: { type: String, default: '', trim: true },
    form: { type: String, default: '', trim: true },
    // What the doctor usually writes for it; filled in on the prescription when picked.
    dose: { type: String, default: '', trim: true },
    frequency: { type: String, default: '', trim: true },
    duration: { type: String, default: '', trim: true },
    instructions: { type: String, default: '', trim: true },
    hidden: { type: Boolean, default: false },
    // How many prescriptions it was written on, so the usual ones come first.
    uses: { type: Number, default: 0 },
  },
  { timestamps: true },
)

drugSchema.index({ clinicId: 1, name: 1, strength: 1, form: 1 }, { unique: true })

drugSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    name: this.name,
    ingredient: this.ingredient,
    strength: this.strength,
    form: this.form,
    dose: this.dose,
    frequency: this.frequency,
    duration: this.duration,
    instructions: this.instructions,
    hidden: this.hidden,
    uses: this.uses,
  }
}

export const Drug = mongoose.model('Drug', drugSchema)
