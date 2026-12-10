import mongoose from 'mongoose'

/** A member's profile photo, served publicly at /public/photos/:userId. */
const userPhotoSchema = new mongoose.Schema(
  {
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true, unique: true },
    contentType: { type: String, required: true },
    data: { type: Buffer, required: true },
  },
  { timestamps: true },
)

export const UserPhoto = mongoose.model('UserPhoto', userPhotoSchema)
