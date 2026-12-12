import crypto from 'node:crypto'
import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'

// Each sign-in gets its own id, so two sign-ins in the same second are still two
// different tokens, and logging out of one leaves the other signed in.
// `sv` is the account's session number: raising it ends every sign-in made before.
export function signAccessToken(user) {
  return jwt.sign(
    { sub: user._id.toString(), sv: user.sessionVersion ?? 0 },
    env.jwtSecret,
    { expiresIn: env.jwtExpiresIn, jwtid: crypto.randomUUID() },
  )
}

export function verifyAccessToken(token) {
  return jwt.verify(token, env.jwtSecret)
}

// A short-lived token proving the password was right, exchanged for an
// access token once the second step passes. It is never accepted as one.
export function signTwoFactorChallenge(userId) {
  return jwt.sign({ sub: userId, purpose: 'two-factor' }, env.jwtSecret, { expiresIn: '5m' })
}

export function verifyTwoFactorChallenge(token) {
  const payload = jwt.verify(token, env.jwtSecret)
  if (payload.purpose !== 'two-factor') throw new Error('Not a two-factor challenge')
  return payload
}
