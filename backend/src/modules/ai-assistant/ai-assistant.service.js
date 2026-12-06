import { betaZodOutputFormat } from '@anthropic-ai/sdk/helpers/beta/zod'
import { env } from '../../config/env.js'
import { ApiError } from '../../utils/api-error.js'
import { clinicToday } from '../../utils/clinic-time.js'
import { canReadPatient } from '../clinical-access/clinical-access.js'
import { Patient } from '../patients/patient.model.js'
import { aiClient } from './ai-client.js'
import { AiUsage } from './ai-usage.model.js'
import { VISIT_NOTE_SYSTEM, visitNoteRequest, visitNoteSchema } from './visit-note.prompt.js'

const MODEL = 'claude-opus-5-5'

function ageOn(dateOfBirth, today) {
  if (!/^\d{4}-\d{2}-\d{2}$/.test(dateOfBirth ?? '')) return null
  const [by, bm, bd] = dateOfBirth.split('-').map(Number)
  const [y, m, d] = today.split('-').map(Number)
  return y - by - (m < bm || (m === bm && d < bd) ? 1 : 0)
}

/** Whether the server has a key and the clinic switched the assistant on. */
export function assistantStatus(clinic) {
  return { available: Boolean(env.anthropicApiKey) || Boolean(aiClient()), enabled: clinic.aiAssistant === true }
}

export async function usageThisMonth(clinic) {
  const month = clinicToday(clinic.timezone).slice(0, 7)
  const usage = await AiUsage.findOne({ clinicId: clinic._id, month })
  return { month, used: usage?.requests ?? 0, limit: env.aiMonthlyLimit }
}

async function claimUse(clinicId, month) {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const claimed = await AiUsage.findOneAndUpdate(
      { clinicId, month, requests: { $lt: env.aiMonthlyLimit } },
      { $inc: { requests: 1 } },
      { new: true },
    )
    if (claimed) return claimed
    if (await AiUsage.exists({ clinicId, month })) return null
    try {
      return await AiUsage.create({ clinicId, month, requests: 1 })
    } catch (error) {
      // Another request created this month's row first: claim from it instead.
      if (error?.code !== 11000) throw error
    }
  }
  return null
}

/**
 * Drafts a visit note from the doctor's dictation. Only the dictation and the
 * patient's age and sex are sent, never their name or contact details.
 */
export async function draftVisitNote({ clinic, scope }, { transcript, patientId }) {
  if (clinic.aiAssistant !== true) {
    throw new ApiError(403, 'The AI assistant is turned off for this clinic')
  }
  const client = aiClient()
  if (!client) {
    throw new ApiError(503, 'The AI assistant is not set up on this server')
  }

  let age = null
  let gender = ''
  if (patientId) {
    const patient = canReadPatient(scope, patientId) ? await Patient.findOne({ _id: patientId, clinicId: clinic._id }) : null
    if (!patient) throw new ApiError(404, 'Patient not found')
    age = ageOn(patient.dateOfBirth, clinicToday(clinic.timezone))
    gender = patient.gender
  }

  // Claim one use before calling, so parallel requests can't pass the monthly cap.
  const month = clinicToday(clinic.timezone).slice(0, 7)
  const claimed = await claimUse(clinic._id, month)
  if (!claimed) {
    throw new ApiError(429, 'The clinic used all its AI drafts for this month')
  }

  let response
  try {
    response = await client.beta.messages.parse({
      model: MODEL,
      max_tokens: 8000,
      // If the model declines, the API retries on a fallback model in the same call.
      betas: ['server-side-fallback-2026-07-01'],
      fallbacks: 'default',
      output_config: { effort: 'medium', format: betaZodOutputFormat(visitNoteSchema) },
      system: VISIT_NOTE_SYSTEM,
      messages: [{ role: 'user', content: visitNoteRequest({ transcript, age, gender }) }],
    })
  } catch (error) {
    await AiUsage.updateOne({ _id: claimed._id }, { $inc: { requests: -1 } })
    console.error('AI visit note failed:', error?.status ?? '', error?.message ?? error)
    throw new ApiError(502, 'The AI assistant is not responding right now. Try again in a minute.')
  }

  await AiUsage.updateOne(
    { _id: claimed._id },
    { $inc: { inputTokens: response.usage?.input_tokens ?? 0, outputTokens: response.usage?.output_tokens ?? 0 } },
  )
  if (response.stop_reason === 'refusal' || !response.parsed_output) {
    throw new ApiError(422, 'The assistant could not draft a note from this text')
  }
  return { draft: response.parsed_output, usage: { used: claimed.requests, limit: env.aiMonthlyLimit } }
}
