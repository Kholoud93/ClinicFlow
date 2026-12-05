import crypto from 'node:crypto'
import { env } from '../config/env.js'

// Time-based one-time passwords (RFC 6238), the codes authenticator apps show.
const STEP_SECONDS = 30
const DIGITS = 6
const ALPHABET = 'ABCDEFGHIJKLMNOPQRSTUVWXYZ234567'

export function base32Encode(buffer) {
  let bits = 0
  let value = 0
  let output = ''
  for (const byte of buffer) {
    value = (value << 8) | byte
    bits += 8
    while (bits >= 5) {
      output += ALPHABET[(value >>> (bits - 5)) & 31]
      bits -= 5
    }
  }
  if (bits > 0) output += ALPHABET[(value << (5 - bits)) & 31]
  return output
}

export function base32Decode(text) {
  let bits = 0
  let value = 0
  const bytes = []
  for (const char of text.replace(/=+$/, '').toUpperCase()) {
    const index = ALPHABET.indexOf(char)
    if (index === -1) throw new Error('Invalid base32')
    value = (value << 5) | index
    bits += 5
    if (bits >= 8) {
      bytes.push((value >>> (bits - 8)) & 255)
      bits -= 8
    }
  }
  return Buffer.from(bytes)
}

export function generateSecret() {
  return base32Encode(crypto.randomBytes(20))
}

function codeAt(secret, step) {
  const counter = Buffer.alloc(8)
  counter.writeBigUInt64BE(BigInt(step))
  const hmac = crypto.createHmac('sha1', base32Decode(secret)).update(counter).digest()
  const offset = hmac[hmac.length - 1] & 15
  const number = (hmac.readUInt32BE(offset) & 0x7fffffff) % 10 ** DIGITS
  return String(number).padStart(DIGITS, '0')
}

export function currentStep(at = Date.now()) {
  return Math.floor(at / 1000 / STEP_SECONDS)
}

/** The code for a time; used by tests. */
export function totpCode(secret, at = Date.now()) {
  return codeAt(secret, currentStep(at))
}

/**
 * The time step a code matches, allowing one step of clock drift either way,
 * or null. Steps at or before `lastStep` are refused so a code works once.
 */
export function verifyTotp(secret, code, lastStep = -1, at = Date.now()) {
  const clean = String(code).replace(/\s/g, '')
  if (!/^\d{6}$/.test(clean)) return null
  const now = currentStep(at)
  for (const step of [now - 1, now, now + 1]) {
    if (step <= lastStep) continue
    const expected = codeAt(secret, step)
    if (crypto.timingSafeEqual(Buffer.from(expected), Buffer.from(clean))) return step
  }
  return null
}

export function otpauthUrl({ secret, account, issuer }) {
  const label = encodeURIComponent(`${issuer}:${account}`)
  return `otpauth://totp/${label}?secret=${secret}&issuer=${encodeURIComponent(issuer)}&algorithm=SHA1&digits=${DIGITS}&period=${STEP_SECONDS}`
}

// Secrets are stored encrypted (AES-256-GCM) so a database leak alone does not reveal them.
function key() {
  return crypto.createHash('sha256').update(env.twoFactorKey).digest()
}

export function encryptSecret(secret) {
  const iv = crypto.randomBytes(12)
  const cipher = crypto.createCipheriv('aes-256-gcm', key(), iv)
  const data = Buffer.concat([cipher.update(secret, 'utf8'), cipher.final()])
  return [iv, cipher.getAuthTag(), data].map((part) => part.toString('base64')).join('.')
}

export function decryptSecret(stored) {
  const [iv, tag, data] = stored.split('.').map((part) => Buffer.from(part, 'base64'))
  const decipher = crypto.createDecipheriv('aes-256-gcm', key(), iv)
  decipher.setAuthTag(tag)
  return Buffer.concat([decipher.update(data), decipher.final()]).toString('utf8')
}

export function hashRecoveryCode(code) {
  return crypto.createHash('sha256').update(code.replace(/[\s-]/g, '').toLowerCase()).digest('hex')
}

/** Ten single-use backup codes like "a1b2c-3d4e5". */
export function generateRecoveryCodes(count = 10) {
  return Array.from({ length: count }, () => {
    const raw = crypto.randomBytes(5).toString('hex')
    return `${raw.slice(0, 5)}-${raw.slice(5)}`
  })
}
