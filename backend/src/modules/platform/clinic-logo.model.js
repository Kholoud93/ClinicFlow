import mongoose from 'mongoose'

/** A clinic's logo image, served publicly at /public/logos/:clinicId. */
const clinicLogoSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true, unique: true },
    contentType: { type: String, required: true },
    data: { type: Buffer, required: true },
  },
  { timestamps: true },
)

export const ClinicLogo = mongoose.model('ClinicLogo', clinicLogoSchema)
