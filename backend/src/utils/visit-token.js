import crypto from 'node:crypto'
import { env } from '../config/env.js'

// A visit's link for the patient is its id plus a signature, so the link can be
// shown to staff at any time without being stored, and nobody can guess another.
const key = () => `${env.jwtSecret}:visit-link`

function signature(id) {
  return crypto.createHmac('sha256', key()).update(String(id)).digest('base64url').slice(0, 22)
}

export function visitToken(id) {
  return `${id}.${signature(id)}`
}

/** The appointment id a token stands for, or null if it was not issued by us. */
export function appointmentIdFromToken(token) {
  const [id, sig] = String(token ?? '').split('.')
  if (!/^[a-f\d]{24}$/i.test(id ?? '') || !sig) return null
  const expected = signature(id)
  if (sig.length !== expected.length) return null
  return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected)) ? id : null
}
