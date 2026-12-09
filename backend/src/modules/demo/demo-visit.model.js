import mongoose from 'mongoose'

/**
 * Sign-ins to the public demo, counted per day (Cairo time) and per demo account.
 * Only counts are kept: nothing about who signed in.
 */
const demoVisitSchema = new mongoose.Schema(
  {
    day: { type: String, required: true, unique: true },
    count: { type: Number, default: 0 },
    roles: { type: Map, of: Number, default: {} },
    lastAt: { type: Date, default: null },
  },
  { versionKey: false },
)

export const DemoVisit = mongoose.model('DemoVisit', demoVisitSchema)
