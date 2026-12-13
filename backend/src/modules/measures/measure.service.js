import crypto from 'node:crypto'
import mongoose from 'mongoose'
import { Appointment } from '../appointments/appointment.model.js'
import { ApiError } from '../../utils/api-error.js'
import { clinicToday } from '../../utils/clinic-time.js'
import { canReadPatient, scopeFilter } from '../clinical-access/clinical-access.js'
import { Clinic } from '../clinics/clinic.model.js'
import { Patient } from '../patients/patient.model.js'
import { raiseRiskFlagFromMeasure } from '../patients/patient.service.js'
import { MEASURES, scoreMeasure } from './measure-definitions.js'
import { MEASURE_SOURCE, MeasureRequest, MeasureResponse } from './measure.model.js'

const LINK_DAYS = 7

function hashToken(token) {
  return crypto.createHash('sha256').update(token).digest('hex')
}

function assertAnswers(measure, answers) {
  const definition = MEASURES[measure]
  if (!definition || !Array.isArray(answers) || answers.length !== definition.items) {
    throw new ApiError(400, `${measure} needs ${definition?.items ?? 0} answers`)
  }
  if (!answers.every((value) => Number.isInteger(value) && value >= 0 && value <= 3)) {
    throw new ApiError(400, 'Each answer must be 0, 1, 2 or 3')
  }
}

async function readablePatient({ clinicId, scope }, patientId) {
  const patient = canReadPatient(scope, patientId) ? await Patient.findOne({ _id: patientId, clinicId }) : null
  if (!patient) {
    throw new ApiError(404, 'Patient not found')
  }
  return patient
}

// A positive answer on the self-harm item raises the patient's risk flag
// (never lowers it) so the whole care team sees it until a clinician reviews.
async function flagSafetyConcern(clinicId, response, byName) {
  if (response.safetyAnswer <= 0) return
  await raiseRiskFlagFromMeasure(clinicId, response.patientId, {
    level: response.safetyAnswer >= 3 ? 'high' : 'moderate',
    date: response.takenOn,
    byName,
  })
}

async function saveResponse(clinicId, fields, byName) {
  const scored = scoreMeasure(fields.measure, fields.answers)
  const response = await MeasureResponse.create({ ...fields, ...scored, clinicId })
  await flagSafetyConcern(clinicId, response, byName)
  return response
}

export async function recordResponse(ctx, input) {
  assertAnswers(input.measure, input.answers)
  const patient = await readablePatient(ctx, input.patientId)
  // A questionnaire is linked only to a visit of this patient at this clinic.
  if (input.appointmentId && !(mongoose.isValidObjectId(input.appointmentId) && await Appointment.exists({ _id: input.appointmentId, clinicId: ctx.clinicId, patientId: patient._id }))) {
    throw new ApiError(400, 'This visit is not one of this patient\'s')
  }
  const response = await saveResponse(
    ctx.clinicId,
    {
      patientId: patient._id,
      measure: input.measure,
      answers: input.answers,
      takenOn: input.takenOn,
      source: MEASURE_SOURCE.CLINICIAN,
      appointmentId: input.appointmentId || null,
      recordedByUserId: ctx.user._id,
      recordedByName: ctx.user.fullName,
      notes: input.notes || '',
    },
    ctx.user.fullName,
  )
  return response.toSafeObject()
}

export async function listResponses({ clinicId, scope }, query) {
  const filter = { clinicId }
  if (query.patientId) filter.patientId = query.patientId
  if (query.measure) filter.measure = query.measure
  if (!scopeFilter(scope, filter)) return []
  const items = await MeasureResponse.find(filter).sort({ takenOn: -1, createdAt: -1 }).limit(500)
  return items.map((item) => item.toSafeObject())
}

export async function getResponse({ clinicId, scope }, responseId) {
  const response = await MeasureResponse.findOne({ _id: responseId, clinicId })
  if (!response || !canReadPatient(scope, response.patientId)) {
    throw new ApiError(404, 'Questionnaire not found')
  }
  return response.toSafeObject()
}

/** Creates a link the patient can open to fill in the questionnaires. The token is only returned here. */
export async function createRequest(ctx, input) {
  const patient = await readablePatient(ctx, input.patientId)
  const token = crypto.randomBytes(24).toString('base64url')
  const request = await MeasureRequest.create({
    clinicId: ctx.clinicId,
    patientId: patient._id,
    measures: [...new Set(input.measures)],
    tokenHash: hashToken(token),
    expiresAt: new Date(Date.now() + LINK_DAYS * 86_400_000),
    createdByUserId: ctx.user._id,
    createdByName: ctx.user.fullName,
  })
  return { ...request.toSafeObject(), token }
}

export async function listRequests(ctx, patientId) {
  await readablePatient(ctx, patientId)
  const items = await MeasureRequest.find({ clinicId: ctx.clinicId, patientId }).sort({ createdAt: -1 }).limit(20)
  return items.map((item) => item.toSafeObject())
}

export async function cancelRequest(ctx, requestId) {
  const request = await MeasureRequest.findOne({ _id: requestId, clinicId: ctx.clinicId })
  if (!request || !canReadPatient(ctx.scope, request.patientId)) {
    throw new ApiError(404, 'Link not found')
  }
  if (request.state() === 'open') {
    request.cancelledAt = new Date()
    await request.save()
  }
  return request.toSafeObject()
}

async function findByToken(token) {
  const request = await MeasureRequest.findOne({ tokenHash: hashToken(token) })
  if (!request) {
    throw new ApiError(404, 'This link is not valid')
  }
  const clinic = await Clinic.findById(request.clinicId)
  return { request, clinic }
}

/** What the patient sees: the clinic and the questionnaires, never their record. */
export async function getPublicRequest(token) {
  const { request, clinic } = await findByToken(token)
  return {
    measures: request.measures,
    status: request.state(),
    expiresAt: request.expiresAt,
    clinic: { name: clinic?.name ?? '', phone: clinic?.phone ?? '' },
  }
}

export async function submitPublicRequest(token, input) {
  const { request, clinic } = await findByToken(token)
  const state = request.state()
  if (state !== 'open') {
    throw new ApiError(410, state === 'completed' ? 'These questionnaires were already sent' : 'This link has expired')
  }
  for (const measure of request.measures) {
    assertAnswers(measure, input.answers?.[measure])
  }

  // Claim the link first so a double submit can't record twice.
  const claimed = await MeasureRequest.findOneAndUpdate(
    { _id: request._id, completedAt: null },
    { $set: { completedAt: new Date() } },
  )
  if (!claimed) {
    throw new ApiError(410, 'These questionnaires were already sent')
  }

  const takenOn = clinicToday(clinic?.timezone)
  let safetyConcern = false
  const saved = []
  const startedAt = new Date()
  try {
    for (const measure of request.measures) {
      const response = await saveResponse(
        request.clinicId,
        {
          patientId: request.patientId,
          measure,
          answers: input.answers[measure],
          takenOn,
          source: MEASURE_SOURCE.PATIENT,
        },
        '',
      )
      saved.push(response._id)
      safetyConcern ||= response.safetyAnswer > 0
    }
  } catch (error) {
    // Nothing half-saved: drop what was stored and reopen the link, so the patient can send again.
    // (A response saved just before its safety flag failed isn't in `saved`, hence the time window.)
    await MeasureResponse.deleteMany({
      $or: [
        { _id: { $in: saved } },
        { clinicId: request.clinicId, patientId: request.patientId, source: MEASURE_SOURCE.PATIENT, createdAt: { $gte: startedAt } },
      ],
    })
    await MeasureRequest.updateOne({ _id: request._id }, { $set: { completedAt: null } })
    throw error
  }
  return { safetyConcern, clinic: { name: clinic?.name ?? '', phone: clinic?.phone ?? '' } }
}
