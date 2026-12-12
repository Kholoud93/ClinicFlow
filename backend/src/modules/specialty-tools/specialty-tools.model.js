import mongoose from 'mongoose'
import { PHOTO_STAGES, PHOTO_TYPES, TOOTH_STATUSES } from './specialty-tools.constants.js'

const id = mongoose.Schema.Types.ObjectId

// One row per tooth that isn't healthy.
const toothSchema = new mongoose.Schema(
  {
    clinicId: { type: id, ref: 'Clinic', required: true },
    patientId: { type: id, ref: 'Patient', required: true },
    tooth: { type: Number, required: true },
    status: { type: String, enum: ['', ...TOOTH_STATUSES], default: '' },
    note: { type: String, default: '', trim: true },
    updatedByName: { type: String, default: '' },
  },
  { timestamps: true },
)

toothSchema.index({ clinicId: 1, patientId: 1, tooth: 1 }, { unique: true })

toothSchema.methods.toSafeObject = function toSafeObject() {
  return {
    tooth: this.tooth,
    status: this.status,
    note: this.note,
    updatedByName: this.updatedByName,
    updatedAt: this.updatedAt,
  }
}

export const DentalTooth = mongoose.model('DentalTooth', toothSchema)

// A clinical photo (before / after). The image itself is only sent on its own request.
const photoSchema = new mongoose.Schema(
  {
    clinicId: { type: id, ref: 'Clinic', required: true },
    patientId: { type: id, ref: 'Patient', required: true },
    area: { type: String, default: '', trim: true },
    stage: { type: String, enum: PHOTO_STAGES, required: true },
    takenOn: { type: String, required: true },
    notes: { type: String, default: '', trim: true },
    contentType: { type: String, enum: PHOTO_TYPES, required: true },
    size: { type: Number, required: true },
    data: { type: Buffer, required: true, select: false },
    addedByName: { type: String, default: '' },
  },
  { timestamps: true },
)

photoSchema.index({ clinicId: 1, patientId: 1, takenOn: -1 })

photoSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    patientId: this.patientId.toString(),
    area: this.area,
    stage: this.stage,
    takenOn: this.takenOn,
    notes: this.notes,
    size: this.size,
    addedByName: this.addedByName,
    createdAt: this.createdAt,
  }
}

export const ClinicalPhoto = mongoose.model('ClinicalPhoto', photoSchema)

// A child's weight, height and head size on one day.
const growthSchema = new mongoose.Schema(
  {
    clinicId: { type: id, ref: 'Clinic', required: true },
    patientId: { type: id, ref: 'Patient', required: true },
    takenOn: { type: String, required: true },
    weightKg: { type: Number, default: null },
    heightCm: { type: Number, default: null },
    headCm: { type: Number, default: null },
    notes: { type: String, default: '', trim: true },
    recordedByName: { type: String, default: '' },
  },
  { timestamps: true },
)

growthSchema.index({ clinicId: 1, patientId: 1, takenOn: 1 })

export const GrowthMeasurement = mongoose.model('GrowthMeasurement', growthSchema)

// One record of the newer tools (vitals, heart, neuro, pregnancy, surgery, body map, eye, laser, physio).
// `data` holds the tool's own fields, checked against tool-entry.schemas.js on every write.
const toolEntrySchema = new mongoose.Schema(
  {
    clinicId: { type: id, ref: 'Clinic', required: true },
    patientId: { type: id, ref: 'Patient', required: true },
    tool: { type: String, required: true },
    kind: { type: String, required: true },
    takenOn: { type: String, required: true },
    parentId: { type: id, default: null },
    data: { type: mongoose.Schema.Types.Mixed, default: {} },
    recordedByName: { type: String, default: '' },
    updatedByName: { type: String, default: '' },
  },
  { timestamps: true, minimize: false },
)

toolEntrySchema.index({ clinicId: 1, patientId: 1, tool: 1, takenOn: 1 })
toolEntrySchema.index({ clinicId: 1, tool: 1, kind: 1 })

toolEntrySchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    patientId: this.patientId.toString(),
    tool: this.tool,
    kind: this.kind,
    takenOn: this.takenOn,
    parentId: this.parentId ? this.parentId.toString() : null,
    data: this.data ?? {},
    recordedByName: this.recordedByName,
    updatedByName: this.updatedByName,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  }
}

export const ToolEntry = mongoose.model('ToolEntry', toolEntrySchema)
