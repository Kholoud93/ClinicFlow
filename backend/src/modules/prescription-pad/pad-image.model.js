import mongoose from 'mongoose'

/**
 * The images a printed prescription is made of: the clinic's printed pad (one per clinic)
 * and each prescriber's signature with stamp (one per clinician profile). Never public:
 * they are read through the API by the clinic's own members.
 */
const padImageSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true },
    kind: { type: String, enum: ['background', 'signature'], required: true },
    doctorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', default: null },
    contentType: { type: String, required: true },
    data: { type: Buffer, required: true },
  },
  { timestamps: true },
)

padImageSchema.index({ clinicId: 1, kind: 1, doctorId: 1 }, { unique: true })

export const PadImage = mongoose.model('PadImage', padImageSchema)
