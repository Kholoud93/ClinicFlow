import { createApp } from './app.js'
import { connectDatabase } from './config/database.js'
import { env } from './config/env.js'
import { CLINIC_TYPE } from './constants/clinic-types.js'
import { Clinic } from './modules/clinics/clinic.model.js'
import { markLegacyPublicDemo } from './modules/demo/public-demo.js'
import { startReminderScheduler } from './modules/reminders/reminder.service.js'

const app = createApp()

connectDatabase(env.mongodbUri)
  .then(async () => {
    await Clinic.updateMany(
      { $or: [{ type: { $exists: false } }, { type: null }, { type: '' }] },
      { $set: { type: CLINIC_TYPE.MENTAL_HEALTH } },
    )
    await markLegacyPublicDemo()
    app.listen(env.port, () => {
      console.log(`Eyadix API listening on port ${env.port}`)
    })
    if (env.remindersEnabled) {
      startReminderScheduler()
    }
  })
  .catch((error) => {
    console.error('MongoDB connection failed:', error.message)
    // Exit so the host restarts the service instead of leaving it half up.
    process.exit(1)
  })
