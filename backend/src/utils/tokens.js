import jwt from 'jsonwebtoken'
import { env } from '../config/env.js'

export function signAccessToken(payload) {
  return jwt.sign(payload, env.jwtSecret, { expiresIn: env.jwtExpiresIn })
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
