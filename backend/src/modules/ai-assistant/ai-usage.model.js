import mongoose from 'mongoose'

// How many AI drafts each clinic used in a month, to cap the cost.
const aiUsageSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true },
    month: { type: String, required: true },
    requests: { type: Number, default: 0 },
    inputTokens: { type: Number, default: 0 },
    outputTokens: { type: Number, default: 0 },
  },
  { timestamps: true },
)

aiUsageSchema.index({ clinicId: 1, month: 1 }, { unique: true })

export const AiUsage = mongoose.model('AiUsage', aiUsageSchema)
