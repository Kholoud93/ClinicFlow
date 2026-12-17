import mongoose from 'mongoose'
import { DEPARTMENTS } from '../../constants/roles.js'

const specialtySchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true, index: true },
    department: { type: String, enum: DEPARTMENTS, required: true, index: true },
    name: { type: String, required: true, trim: true },
    description: { type: String, default: '', trim: true },
    active: { type: Boolean, default: true },
    // Deleted by the clinic owner while doctors, services or visits still use it:
    // gone from every list and picker, kept only so old records still show its name.
    deletedAt: { type: Date, default: null },
  },
  { timestamps: true },
)

specialtySchema.index({ clinicId: 1, name: 1 }, { unique: true })

specialtySchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    clinicId: this.clinicId.toString(),
    department: this.department,
    name: this.name,
    description: this.description,
    active: this.active,
    deleted: Boolean(this.deletedAt),
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  }
}

export const Specialty = mongoose.model('Specialty', specialtySchema)
