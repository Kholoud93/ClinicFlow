import bcrypt from 'bcryptjs'

const rounds = 10

export async function hashPassword(password) {
  return bcrypt.hash(password, rounds)
}

export async function comparePassword(password, passwordHash) {
  return bcrypt.compare(password, passwordHash)
}
