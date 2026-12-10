import webpush from 'web-push'
import { env } from '../../config/env.js'
import { ApiError } from '../../utils/api-error.js'
import { PushKeys, PushSubscription } from './push.model.js'

/**
 * Push services run by the browsers (Chrome/Android, Safari/iPhone, Firefox, Edge).
 * The server only ever sends to these, so a member can't point it at another address.
 */
const PUSH_HOSTS = [/^fcm\.googleapis\.com$/, /(^|\.)push\.apple\.com$/, /(^|\.)push\.services\.mozilla\.com$/, /(^|\.)notify\.windows\.com$/]

export function isPushEndpoint(endpoint) {
  try {
    const url = new URL(endpoint)
    // The tests deliver to a local server standing in for a browser's push service.
    if (env.nodeEnv === 'test' && url.hostname === '127.0.0.1') return true
    return url.protocol === 'https:' && PUSH_HOSTS.some((host) => host.test(url.hostname))
  } catch {
    return false
  }
}

let keys = null

/** The signing keys, made on first use. Two servers starting together end up with the same pair. */
async function pushKeys() {
  if (keys) return keys
  const fresh = webpush.generateVAPIDKeys()
  await PushKeys.updateOne({ _id: 'vapid' }, { $setOnInsert: fresh }, { upsert: true }).catch((error) => {
    if (error?.code !== 11000) throw error
  })
  const stored = await PushKeys.findById('vapid').select('+privateKey').lean()
  keys = { publicKey: stored.publicKey, privateKey: stored.privateKey }
  return keys
}

export async function publicKey() {
  return (await pushKeys()).publicKey
}

/** Saves this device for the signed-in member; a device moves to whoever subscribed it last. */
export async function subscribe(user, input) {
  if (!isPushEndpoint(input.endpoint)) {
    throw new ApiError(400, 'This is not a browser push address')
  }
  await PushSubscription.updateOne(
    { endpoint: input.endpoint },
    { $set: { userId: user._id, keys: input.keys, language: input.language ?? 'ar' } },
    { upsert: true },
  )
  return { subscribed: true }
}

export async function unsubscribe(user, endpoint) {
  await PushSubscription.deleteOne({ endpoint, userId: user._id })
  return { subscribed: false }
}

/**
 * Sends a notice to every device of these members. `build(language)` returns
 * { title, body, url, tag }. Failures are logged and never reach the caller;
 * devices the push service says are gone are forgotten.
 */
export async function sendPush(userIds, build) {
  if (!userIds.length) return
  try {
    const devices = await PushSubscription.find({ userId: { $in: userIds } }).lean()
    if (!devices.length) return
    const { publicKey: pub, privateKey } = await pushKeys()
    const options = { vapidDetails: { subject: env.appUrl.startsWith('https:') ? env.appUrl : 'https://eyadix.app', publicKey: pub, privateKey }, TTL: 60 * 60, urgency: 'high' }
    await Promise.all(devices.map(async (device) => {
      try {
        // web-push encrypts and signs; the request itself goes out with fetch.
        const request = webpush.generateRequestDetails({ endpoint: device.endpoint, keys: device.keys }, JSON.stringify(build(device.language)), options)
        const response = await fetch(request.endpoint, { method: request.method, headers: request.headers, body: request.body, signal: AbortSignal.timeout(10_000) })
        if (response.status === 404 || response.status === 410) {
          await PushSubscription.deleteOne({ _id: device._id })
        } else if (!response.ok) {
          console.error(`[push] could not send: ${response.status}`)
        }
      } catch (error) {
        console.error(`[push] could not send: ${error?.message ?? error}`)
      }
    }))
  } catch (error) {
    console.error(`[push] ${error.message}`)
  }
}
