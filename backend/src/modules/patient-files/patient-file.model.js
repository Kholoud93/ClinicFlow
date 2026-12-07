import mongoose from 'mongoose'
import { FILE_CATEGORIES, FILE_TYPES } from './patient-file.constants.js'

const id = mongoose.Schema.Types.ObjectId

const patientFileSchema = new mongoose.Schema(
  {
    clinicId: { type: id, ref: 'Clinic', required: true },
    patientId: { type: id, ref: 'Patient', required: true },
    category: { type: String, enum: FILE_CATEGORIES, required: true },
    title: { type: String, required: true, trim: true },
    // The date on the document (when the test or scan was done), not the upload date.
    documentDate: { type: String, required: true },
    notes: { type: String, default: '', trim: true },
    fileName: { type: String, default: '', trim: true },
    contentType: { type: String, enum: FILE_TYPES, required: true },
    size: { type: Number, required: true },
    data: { type: Buffer, required: true, select: false },
    addedByName: { type: String, default: '' },
  },
  { timestamps: true },
)

patientFileSchema.index({ clinicId: 1, patientId: 1, documentDate: -1 })

patientFileSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    patientId: this.patientId.toString(),
    category: this.category,
    title: this.title,
    documentDate: this.documentDate,
    notes: this.notes,
    fileName: this.fileName,
    contentType: this.contentType,
    size: this.size,
    addedByName: this.addedByName,
    createdAt: this.createdAt,
  }
}

export const PatientFile = mongoose.model('PatientFile', patientFileSchema)
