import mongoose from 'mongoose'

/**
 * Empties the test database and builds every index again before the tests start.
 * Mongoose starts building indexes as soon as it connects; dropping the database
 * while that runs can leave a collection without its unique index, so checks that
 * rely on one (a duplicate drug, a booking lock) pass or fail by timing.
 */
export async function freshDatabase() {
  await Promise.all(Object.values(mongoose.connection.models).map((model) => model.init()))
  await mongoose.connection.dropDatabase()
  await mongoose.connection.syncIndexes()
}
