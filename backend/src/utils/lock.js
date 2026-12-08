import crypto from 'node:crypto'
import mongoose from 'mongoose'
import { ApiError } from './api-error.js'

// A short-lived lock per key (an invoice, a patient's balance, a clinician's day),
// so a "check, then write" step can't interleave with the same step from another
// request. It works on a standalone MongoDB too, where transactions don't exist.
// A lock left behind by a crashed request expires on its own.
const lockSchema = new mongoose.Schema(
  {
    _id: { type: String },
    owner: { type: String, required: true },
    expiresAt: { type: Date, required: true },
  },
  { versionKey: false },
)
lockSchema.index({ expiresAt: 1 }, { expireAfterSeconds: 0 })

export const Lock = mongoose.models.Lock || mongoose.model('Lock', lockSchema)

const HOLD_MS = 15_000
const WAIT_MS = 10_000
const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

async function acquire(key, owner) {
  const deadline = Date.now() + WAIT_MS
  for (;;) {
    try {
      await Lock.create({ _id: key, owner, expiresAt: new Date(Date.now() + HOLD_MS) })
      return
    } catch (error) {
      if (error?.code !== 11000) throw error
    }
    // Someone else holds it: take it over only if it has expired, otherwise wait.
    await Lock.deleteOne({ _id: key, expiresAt: { $lt: new Date() } })
    if (Date.now() > deadline) throw new ApiError(409, 'Another change is in progress, please try again')
    await sleep(15 + Math.random() * 25)
  }
}

/** Runs `run` while holding every key (taken in a fixed order, so two callers can't deadlock). */
export async function withLocks(keys, run) {
  const owner = crypto.randomUUID()
  const ordered = [...new Set(keys.filter(Boolean).map(String))].sort()
  const held = []
  try {
    for (const key of ordered) {
      await acquire(key, owner)
      held.push(key)
    }
    return await run()
  } finally {
    await Promise.all(held.map((key) => Lock.deleteOne({ _id: key, owner })))
  }
}

export const invoiceLock = (invoiceId) => `invoice:${invoiceId}`
export const balanceLock = (clinicId, patientId) => `balance:${clinicId}:${patientId}`
