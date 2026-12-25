import mongoose from 'mongoose'

const id = mongoose.Schema.Types.ObjectId

export const CV_TYPES = [
  'application/pdf',
  'application/msword',
  'application/vnd.openxmlformats-officedocument.wordprocessingml.document',
]
// Kept with the application in the database, so a CV stays small.
export const CV_MAX_BYTES = 5 * 1024 * 1024
export const APPLICATION_STATUSES = ['new', 'reviewed', 'contacted', 'rejected']

/** Someone asking to join the clinic's team from its website, with their CV. */
const jobApplicationSchema = new mongoose.Schema(
  {
    clinicId: { type: id, ref: 'Clinic', required: true },
    fullName: { type: String, required: true, trim: true },
    phone: { type: String, required: true, trim: true },
    email: { type: String, default: '', trim: true },
    position: { type: String, required: true, trim: true },
    message: { type: String, default: '', trim: true },
    status: { type: String, enum: APPLICATION_STATUSES, default: 'new' },
    fileName: { type: String, default: '', trim: true },
    contentType: { type: String, enum: CV_TYPES, required: true },
    size: { type: Number, required: true },
    data: { type: Buffer, required: true, select: false },
  },
  { timestamps: true },
)

jobApplicationSchema.index({ clinicId: 1, createdAt: -1 })

jobApplicationSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    fullName: this.fullName,
    phone: this.phone,
    email: this.email,
    position: this.position,
    message: this.message,
    status: this.status,
    fileName: this.fileName,
    contentType: this.contentType,
    size: this.size,
    createdAt: this.createdAt,
  }
}

export const JobApplication = mongoose.model('JobApplication', jobApplicationSchema)
