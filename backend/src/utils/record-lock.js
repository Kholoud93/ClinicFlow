import { ApiError } from './api-error.js'

const HOLD_MS = 15_000
const WAIT_MS = 100
const TRIES = 50

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Runs `work` while holding a short lock stored on one document, so two
 * requests can't both check the same thing and then both write. The lock is
 * a timestamp in `field`, taken atomically; one left behind by a crash
 * simply expires.
 */
export async function withRecordLock(Model, filter, field, { busy, missing }, work) {
  let taken = null
  for (let attempt = 0; attempt < TRIES && !taken; attempt += 1) {
    const now = new Date()
    taken = await Model.findOneAndUpdate(
      { ...filter, $or: [{ [field]: null }, { [field]: { $lt: now } }] },
      { $set: { [field]: new Date(now.getTime() + HOLD_MS) } },
      { new: true, projection: { _id: 1, [field]: 1 } },
    )
    if (!taken) {
      if (!(await Model.exists(filter))) throw new ApiError(404, missing)
      await sleep(WAIT_MS)
    }
  }
  if (!taken) {
    throw new ApiError(409, busy)
  }
  try {
    return await work()
  } finally {
    // Release only our own hold.
    await Model.updateOne({ ...filter, [field]: taken[field] }, { $set: { [field]: null } })
  }
}
