import { ApiError } from '../../utils/api-error.js'
import { Patient } from '../patients/patient.model.js'

const HOLD_MS = 15_000
const WAIT_MS = 100
const TRIES = 50

const sleep = (ms) => new Promise((resolve) => setTimeout(resolve, ms))

/**
 * Runs `work` while holding the patient's money lock, so two desks can't both
 * check the same balance (or what is left on an invoice) and then both pay.
 * The lock is a timestamp on the patient, taken atomically; one left behind
 * by a crash simply expires.
 */
export async function withPatientLock(clinicId, patientId, work) {
  let taken = null
  for (let attempt = 0; attempt < TRIES && !taken; attempt += 1) {
    const now = new Date()
    taken = await Patient.findOneAndUpdate(
      { _id: patientId, clinicId, $or: [{ moneyLockUntil: null }, { moneyLockUntil: { $lt: now } }] },
      { $set: { moneyLockUntil: new Date(now.getTime() + HOLD_MS) } },
      { new: true, projection: { _id: 1, moneyLockUntil: 1 } },
    )
    if (!taken) {
      if (!(await Patient.exists({ _id: patientId, clinicId }))) throw new ApiError(404, 'Patient not found')
      await sleep(WAIT_MS)
    }
  }
  if (!taken) {
    throw new ApiError(409, 'Another payment for this patient is being saved; try again')
  }
  try {
    return await work()
  } finally {
    // Release only our own hold.
    await Patient.updateOne({ _id: patientId, clinicId, moneyLockUntil: taken.moneyLockUntil }, { $set: { moneyLockUntil: null } })
  }
}
