import Anthropic from '@anthropic-ai/sdk'
import { env } from '../../config/env.js'

let client = null

/** The Claude client, or null when no API key is set. Tests swap in a fake. */
export function aiClient() {
  if (client) return client
  if (!env.anthropicApiKey) return null
  client = new Anthropic({ apiKey: env.anthropicApiKey, timeout: 90_000, maxRetries: 2 })
  return client
}

export function setAiClient(next) {
  client = next
}
