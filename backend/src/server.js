import { createApp } from './app.js'
import { connectDatabase } from './config/database.js'
import { env } from './config/env.js'
import { CLINIC_TYPE } from './constants/clinic-types.js'
import { Clinic } from './modules/clinics/clinic.model.js'
import { startDemoRefreshScheduler } from './modules/demo/demo-refresh.js'
import { markLegacyPublicDemo } from './modules/demo/public-demo.js'
import { startReminderScheduler } from './modules/reminders/reminder.service.js'

const app = createApp()

connectDatabase(env.mongodbUri)
  .then(async () => {
    await Clinic.updateMany(
      { $or: [{ type: { $exists: false } }, { type: null }, { type: '' }] },
      { $set: { type: CLINIC_TYPE.MENTAL_HEALTH } },
    )
    // A one-off mark for an older demo; serving traffic doesn't depend on it.
    await markLegacyPublicDemo().catch((error) => console.error('Could not check the public demo clinic:', error.message))
    app.listen(env.port, () => {
      console.log(`Eyadix API listening on port ${env.port}`)
    })
    if (env.remindersEnabled) {
      startReminderScheduler()
    }
    // The private sales demos (and only those) move their visits along with the calendar.
    if (process.env.DEMO_REFRESH !== 'off') {
      startDemoRefreshScheduler()
    }
  })
  .catch((error) => {
    console.error('MongoDB connection failed:', error.message)
    // Exit so the host restarts the service instead of leaving it half up.
    process.exit(1)
  })
