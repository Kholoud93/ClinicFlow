// Rewrites each patient file's phone key (phoneDigits) in today's form: Egyptian mobiles
// as 01XXXXXXXXX however they were typed, Arabic digits as Latin ones. Files saved before
// this form was used keep their old key, so a booking typed another way can't find them.
// Usage: npm run normalize-phones            (only reports what would change)
//        APPLY=1 npm run normalize-phones    (writes the changes)
import mongoose from 'mongoose'
import { connectDatabase } from '../config/database.js'
import { env } from '../config/env.js'
import { Patient } from '../modules/patients/patient.model.js'
import { phoneDigits } from '../utils/phone-digits.js'

const apply = process.env.APPLY === '1'

await connectDatabase(env.mongodbUri)
try {
  let checked = 0
  const changes = []
  for await (const patient of Patient.find({}).select('_id clinicId phone phoneDigits').lean().cursor()) {
    checked += 1
    const key = phoneDigits(patient.phone)
    if (key && key !== patient.phoneDigits) changes.push({ updateOne: { filter: { _id: patient._id, phoneDigits: patient.phoneDigits }, update: { $set: { phoneDigits: key } } } })
  }
  console.log(`${checked} patient files checked, ${changes.length} with an old phone key.`)
  if (!changes.length) {
    // Nothing to do.
  } else if (apply) {
    let written = 0
    for (let index = 0; index < changes.length; index += 500) {
      written += (await Patient.bulkWrite(changes.slice(index, index + 500), { ordered: false })).modifiedCount
    }
    console.log(`${written} updated.`)
  } else {
    console.log('Nothing written. Run again with APPLY=1 to update them.')
  }
} finally {
  await mongoose.disconnect()
}
