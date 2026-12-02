import { createApp } from './app.js'
import { connectDatabase } from './config/database.js'
import { env } from './config/env.js'

const app = createApp()

app.listen(env.port, () => {
  console.log(`ClinicFlow API listening on port ${env.port}`)
})

connectDatabase(env.mongodbUri).catch((error) => {
  console.error('MongoDB connection failed:', error.message)
})
