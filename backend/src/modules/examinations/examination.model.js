import mongoose from 'mongoose'

const id = mongoose.Schema.Types.ObjectId

// One labelled answer inside a section ("Mood & Affect", "Father").
const fieldSchema = new mongoose.Schema(
  {
    label: { type: String, required: true, trim: true },
    value: { type: String, default: '', trim: true },
  },
  { _id: false },
)

// A part of the examination ("HPI", "MSE"): free text, labelled answers, or both.
const sectionSchema = new mongoose.Schema(
  {
    title: { type: String, required: true, trim: true },
    text: { type: String, default: '', trim: true },
    fields: { type: [fieldSchema], default: [] },
  },
  { _id: false },
)

/**
 * A clinical examination on a patient's file: the clinician's structured
 * assessment (complaint, history, mental state, plan), kept apart from
 * session notes. Examinations brought from another system keep its id, so
 * importing the same file twice adds nothing.
 */
const examinationSchema = new mongoose.Schema(
  {
    clinicId: { type: id, ref: 'Clinic', required: true },
    patientId: { type: id, ref: 'Patient', required: true },
    doctorId: { type: id, ref: 'Doctor', default: null },
    authorUserId: { type: id, ref: 'User', default: null },
    authorName: { type: String, default: '', trim: true },
    date: { type: String, required: true },
    sections: { type: [sectionSchema], default: [] },
    sourceId: { type: String, default: undefined },
    // When it was written in the old system (imported examinations only).
    writtenAt: { type: Date, default: null },
  },
  { timestamps: true },
)

examinationSchema.index({ clinicId: 1, patientId: 1, date: -1 })
examinationSchema.index({ clinicId: 1, sourceId: 1 }, { unique: true, partialFilterExpression: { sourceId: { $type: 'string' } } })

examinationSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    patientId: this.patientId.toString(),
    doctorId: this.doctorId ? this.doctorId.toString() : null,
    authorName: this.authorName,
    date: this.date,
    sections: this.sections.map((section) => ({
      title: section.title,
      text: section.text,
      fields: section.fields.map((field) => ({ label: field.label, value: field.value })),
    })),
    imported: Boolean(this.sourceId),
    writtenAt: this.writtenAt ?? this.createdAt,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  }
}

export const Examination = mongoose.model('Examination', examinationSchema)
