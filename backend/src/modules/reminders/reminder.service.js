import { APPOINTMENT_MODE, APPOINTMENT_STATUS, CLINIC_STATUS } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { clinicNow } from '../../utils/clinic-time.js'
import { sendMail } from '../../utils/mailer.js'
import { Appointment } from '../appointments/appointment.model.js'
import { Clinic } from '../clinics/clinic.model.js'
import { Doctor } from '../doctors/doctor.model.js'
import { Patient } from '../patients/patient.model.js'

const OPEN_STATUSES = [APPOINTMENT_STATUS.PENDING, APPOINTMENT_STATUS.CONFIRMED]

function when(appointment, locale) {
  // startAt holds the clinic's wall-clock time in UTC fields.
  return new Intl.DateTimeFormat(locale, {
    timeZone: 'UTC',
    weekday: 'long',
    day: 'numeric',
    month: 'long',
    hour: 'numeric',
    minute: '2-digit',
  }).format(appointment.startAt)
}

/** The reminder, in Arabic then English, since we don't know the patient's language. */
export function reminderMessage({ clinic, patient, doctor, appointment }) {
  const online = appointment.mode === APPOINTMENT_MODE.ONLINE
  const clinician = doctor ? `${doctor.firstName} ${doctor.lastName}`.trim() : ''
  const arabic = [
    `مرحباً ${patient.firstName}،`,
    `نذكّرك بموعدك في ${clinic.name} يوم ${when(appointment, 'ar-EG')}${clinician ? ` مع ${clinician}` : ''}.`,
    online
      ? appointment.meetingUrl
        ? `الجلسة عبر الإنترنت، ويمكنك الدخول إليها من هذا الرابط: ${appointment.meetingUrl}`
        : 'الجلسة عبر الإنترنت، وسنرسل لك رابط الدخول قبل الموعد.'
      : `العنوان: ${clinic.address}`,
    `لتغيير الموعد أو إلغائه، يُرجى الاتصال بنا على ${clinic.phone}.`,
  ]
  const english = [
    `Hello ${patient.firstName},`,
    `This is a reminder of your appointment at ${clinic.name} on ${when(appointment, 'en-GB')}${clinician ? ` with ${clinician}` : ''}.`,
    online
      ? appointment.meetingUrl
        ? `This is an online session. Join here: ${appointment.meetingUrl}`
        : 'This is an online session. We will send you the link before it starts.'
      : `Address: ${clinic.address}`,
    `To change or cancel, call us on ${clinic.phone}.`,
  ]
  return {
    subject: `تذكير بموعدك · Appointment reminder – ${clinic.name}`,
    text: `${arabic.join('\n')}\n\n---\n\n${english.join('\n')}\n`,
  }
}

async function deliver(appointment, clinic) {
  const [patient, doctor] = await Promise.all([
    Patient.findOne({ _id: appointment.patientId, clinicId: clinic._id }),
    Doctor.findOne({ _id: appointment.doctorId, clinicId: clinic._id }),
  ])
  if (!patient?.email) {
    return false
  }
  await sendMail({ to: patient.email, ...reminderMessage({ clinic, patient, doctor, appointment }) })
  appointment.reminderSentAt = new Date()
  await appointment.save()
  return true
}

/** Sends a reminder now, at reception's request. */
export async function sendReminder(clinic, appointmentId) {
  const appointment = await Appointment.findOne({ _id: appointmentId, clinicId: clinic._id })
  if (!appointment) {
    throw new ApiError(404, 'Appointment not found')
  }
  if (!OPEN_STATUSES.includes(appointment.status)) {
    throw new ApiError(409, 'Only upcoming appointments can be reminded')
  }
  if (!(await deliver(appointment, clinic))) {
    throw new ApiError(400, 'This patient has no email address')
  }
  return appointment.toSafeObject()
}

/** Emails every patient whose appointment starts within their clinic's reminder window. */
export async function sendDueReminders(at = new Date()) {
  const clinics = await Clinic.find({
    'reminders.enabled': { $ne: false },
    status: { $ne: CLINIC_STATUS.SUSPENDED },
  })
  let sent = 0
  for (const clinic of clinics) {
    const now = clinicNow(clinic.timezone, at)
    const until = new Date(now.getTime() + (clinic.reminders?.hoursBefore ?? 24) * 3_600_000)
    const due = await Appointment.find({
      clinicId: clinic._id,
      status: { $in: OPEN_STATUSES },
      reminderSentAt: null,
      startAt: { $gt: now, $lte: until },
    })
    for (const appointment of due) {
      try {
        if (await deliver(appointment, clinic)) sent += 1
      } catch (error) {
        console.error(`[reminders] could not remind appointment ${appointment._id}: ${error.message}`)
      }
    }
  }
  return sent
}

export function startReminderScheduler(intervalMinutes = 10) {
  const run = () => {
    sendDueReminders().catch((error) => console.error('[reminders]', error.message))
  }
  run()
  const timer = setInterval(run, intervalMinutes * 60_000)
  timer.unref()
  return timer
}
