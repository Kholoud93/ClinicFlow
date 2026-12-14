import { ApiError } from '../../utils/api-error.js'
import { clinicToday } from '../../utils/clinic-time.js'
import { canReadPatient } from '../clinical-access/clinical-access.js'
import { MeasureResponse, MEASURE_SOURCE } from '../measures/measure.model.js'
import { scoreMeasure } from '../measures/measure-definitions.js'
import { Patient } from '../patients/patient.model.js'
import { Screening } from './screening.model.js'

// Site tests that are also the clinic's tracked questionnaires, scored the same way.
const MEASURE_FOR_TEST = { depression: { measure: 'phq9', items: 9 }, anxiety: { measure: 'gad7', items: 7 } }

/**
 * Keeps a site test the visitor sent with their booking on their file. A
 * depression or anxiety test also joins the patient's questionnaire history.
 */
export async function saveBookingScreening(clinic, patientId, appointmentId, input) {
  const takenOn = clinicToday(clinic.timezone)
  const tracked = MEASURE_FOR_TEST[input.test]
  const answers = tracked && input.answers.length === tracked.items && input.answers.every((value) => value <= 3) ? input.answers : null
  const scored = answers ? scoreMeasure(tracked.measure, answers) : null
  const screening = await Screening.create({
    clinicId: clinic._id,
    patientId,
    appointmentId,
    test: input.test,
    instrument: input.instrument,
    title: input.title,
    score: scored ? scored.score : input.score,
    max: input.max,
    band: input.band ?? '',
    level: input.level,
    // Worked out here, not taken from the page.
    flagged: Boolean(scored && scored.safetyAnswer > 0),
    items: input.items,
    takenOn,
  })
  if (scored) {
    await MeasureResponse.create({
      clinicId: clinic._id,
      patientId,
      measure: tracked.measure,
      answers,
      ...scored,
      takenOn,
      source: MEASURE_SOURCE.PATIENT,
      appointmentId,
      notes: 'Website test sent with the booking',
    })
  }
  return screening
}

export async function listScreenings(ctx, patientId) {
  const patient = canReadPatient(ctx.scope, patientId) ? await Patient.exists({ _id: patientId, clinicId: ctx.clinicId }) : null
  if (!patient) throw new ApiError(404, 'Patient not found')
  const items = await Screening.find({ clinicId: ctx.clinicId, patientId }).sort({ createdAt: -1 }).limit(200)
  return items.map((item) => item.toSafeObject())
}
