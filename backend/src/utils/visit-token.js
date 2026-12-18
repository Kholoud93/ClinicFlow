import crypto from 'node:crypto'
import { env } from '../config/env.js'

// A visit's link for the patient is its id plus a signature, so the link can be
// shown to staff at any time without being stored, and nobody can guess another.
const key = () => `${env.jwtSecret}:visit-link`

// A visit moved to another patient gets a new version, so the link sent to the
// first patient stops working. Version 0 keeps the links already sent valid.
function signature(id, version = 0) {
  const input = version ? `${id}:${version}` : String(id)
  return crypto.createHmac('sha256', key()).update(input).digest('base64url').slice(0, 22)
}

export function visitToken(id, version = 0) {
  return `${id}.${signature(id, version)}`
}

/** The appointment id a token names, before checking it (see visitTokenMatches). */
export function appointmentIdFromToken(token) {
  const [id, sig] = String(token ?? '').split('.')
  return /^[a-f\d]{24}$/i.test(id ?? '') && sig ? id : null
}

/** Whether the token was issued by us for this visit at its current link version. */
export function visitTokenMatches(token, id, version = 0) {
  const sig = String(token ?? '').split('.')[1] ?? ''
  const expected = signature(id, version)
  if (sig.length !== expected.length) return false
  return crypto.timingSafeEqual(Buffer.from(sig), Buffer.from(expected))
}
