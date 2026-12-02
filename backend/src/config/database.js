import mongoose from 'mongoose'

export async function connectDatabase(uri) {
  mongoose.connection.on('error', (error) => {
    console.error('MongoDB connection error:', error.message)
  })

  mongoose.connection.on('connected', () => {
    console.log('MongoDB connected')
  })

  await mongoose.connect(uri, { serverSelectionTimeoutMS: 5000 })
}

export function getDatabaseStatus() {
  if (mongoose.connection.readyState === 1) {
    return 'connected'
  }
  if (mongoose.connection.readyState === 2) {
    return 'connecting'
  }
  return 'disconnected'
}
