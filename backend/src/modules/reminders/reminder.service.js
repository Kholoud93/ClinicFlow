import { APPOINTMENT_MODE, APPOINTMENT_STATUS, CLINIC_STATUS } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { clinicNow } from '../../utils/clinic-time.js'
import { sendMail } from '../../utils/mailer.js'
import { Appointment } from '../appointments/appointment.model.js'
import { stillUpcoming } from '../appointments/open-until.js'
import { Clinic } from '../clinics/clinic.model.js'
import { Doctor } from '../doctors/doctor.model.js'
import { Patient } from '../patients/patient.model.js'

/** Names as patients read them in Arabic: the Arabic name when the clinic gave one. */
const arClinic = (clinic) => clinic.nameAr || clinic.name
const arClinician = (doctor) => (doctor ? doctor.nameAr || `${doctor.firstName} ${doctor.lastName}`.trim() : '')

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
    hour12: true,
  }).format(appointment.startAt)
}

/** The reminder, in Arabic then English, since we don't know the patient's language. */
export function reminderMessage({ clinic, patient, doctor, appointment }) {
  const online = appointment.mode === APPOINTMENT_MODE.ONLINE
  const clinician = doctor ? `${doctor.firstName} ${doctor.lastName}`.trim() : ''
  const arClinicianName = arClinician(doctor)
  const arabic = [
    `مرحباً ${patient.firstName}،`,
    `نذكّرك بموعدك في ${arClinic(clinic)} يوم ${when(appointment, 'ar-EG')}${arClinicianName ? ` مع ${arClinicianName}` : ''}.`,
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

/** The cancellation notice, in Arabic then English, for one or more sessions. */
export function cancellationMessage({ clinic, patient, appointments }) {
  const arabicDates = appointments.map((item) => `- ${when(item, 'ar-EG')}`)
  const englishDates = appointments.map((item) => `- ${when(item, 'en-GB')}`)
  const several = appointments.length > 1
  const arabic = [
    `مرحباً ${patient.firstName}،`,
    several ? `نود إبلاغك بإلغاء مواعيدك التالية في ${arClinic(clinic)}:` : `نود إبلاغك بإلغاء موعدك في ${arClinic(clinic)}:`,
    ...arabicDates,
    `لحجز موعد جديد، يُرجى الاتصال بنا على ${clinic.phone}.`,
  ]
  const english = [
    `Hello ${patient.firstName},`,
    several
      ? `The following appointments at ${clinic.name} have been cancelled:`
      : `Your appointment at ${clinic.name} has been cancelled:`,
    ...englishDates,
    `To book a new time, call us on ${clinic.phone}.`,
  ]
  return {
    subject: `إلغاء موعد · Appointment cancelled – ${clinic.name}`,
    text: `${arabic.join('\n')}\n\n---\n\n${english.join('\n')}\n`,
  }
}

/** The notice that a clinician called off the day, with where to book again. */
export function dayOffMessage({ clinic, patient, doctor, appointments, bookUrl }) {
  const clinician = doctor ? `${doctor.firstName} ${doctor.lastName}`.trim() : ''
  const arabicDates = appointments.map((item) => `- ${when(item, 'ar-EG')}`)
  const englishDates = appointments.map((item) => `- ${when(item, 'en-GB')}`)
  const arabic = [
    `مرحباً ${patient.firstName}،`,
    `نعتذر منك، ${arClinician(doctor) || 'الطبيب'} لن يتمكن من الحضور في هذا اليوم، لذلك تم إلغاء موعدك في ${arClinic(clinic)}:`,
    ...arabicDates,
    bookUrl ? `هل تحب أن تحجز موعداً آخر؟ يمكنك الحجز من هنا: ${bookUrl}` : 'هل تحب أن تحجز موعداً آخر؟',
    clinic.phone ? `أو اتصل بنا على ${clinic.phone}.` : '',
  ].filter(Boolean)
  const english = [
    `Hello ${patient.firstName},`,
    `We're sorry: ${clinician || 'your clinician'} can't be in on this day, so your appointment at ${clinic.name} has been cancelled:`,
    ...englishDates,
    bookUrl ? `Would you like another time? Book here: ${bookUrl}` : 'Would you like to book another time?',
    clinic.phone ? `Or call us on ${clinic.phone}.` : '',
  ].filter(Boolean)
  return {
    subject: `اعتذار وإلغاء موعد · Appointment cancelled – ${clinic.name}`,
    text: `${arabic.join('\n')}\n\n---\n\n${english.join('\n')}\n`,
  }
}

/**
 * Emails each patient whose visit was cancelled because their clinician called
 * off the day. Sent whatever the clinic's cancellation-email setting, since the
 * patient did nothing and must hear of it. Runs in the background.
 */
export function notifyDayOff(clinicId, appointments, bookUrl) {
  const run = async () => {
    const clinic = await Clinic.findById(clinicId)
    if (!clinic) return
    // Never asks a patient to rebook a visit whose time has already gone.
    for (const item of await stillUpcoming(clinic._id, appointments, clinicNow(clinic.timezone))) {
      const [patient, doctor] = await Promise.all([
        Patient.findOne({ _id: item.patientId, clinicId: clinic._id }),
        Doctor.findOne({ _id: item.doctorId, clinicId: clinic._id }),
      ])
      if (!patient?.email) continue
      await sendMail({ to: patient.email, ...dayOffMessage({ clinic, patient, doctor, appointments: [item], bookUrl }) })
    }
  }
  return run().catch((error) => {
    console.error(`[mail] day-off notice for clinic ${clinicId} failed: ${error.message}`)
  })
}

/**
 * Emails patients whose upcoming appointments were just cancelled, one email
 * per patient. Past sessions are skipped. Runs in the background: a mail
 * failure is logged and never fails the cancellation itself.
 */
export function notifyCancellation(clinicId, appointments) {
  const run = async () => {
    const clinic = await Clinic.findById(clinicId)
    if (!clinic || clinic.reminders?.cancellationEmail === false) return
    const now = clinicNow(clinic.timezone)
    // A timed visit counts if it hadn't started; an arrival-order one while its day is still open.
    const upcoming = await stillUpcoming(clinic._id, appointments, now)
    const byPatient = new Map()
    for (const item of upcoming) {
      const key = item.patientId.toString()
      byPatient.set(key, [...(byPatient.get(key) ?? []), item])
    }
    for (const [patientId, items] of byPatient) {
      const patient = await Patient.findOne({ _id: patientId, clinicId: clinic._id })
      if (!patient?.email) continue
      items.sort((a, b) => a.startAt - b.startAt)
      await sendMail({ to: patient.email, ...cancellationMessage({ clinic, patient, appointments: items }) })
    }
  }
  return run().catch((error) => {
    console.error(`[mail] cancellation notice for clinic ${clinicId} failed: ${error.message}`)
  })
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
  return true
}

/**
 * Marks the reminder as sent before the email goes out, so two runs (two
 * server instances, or a run that overlaps the next) never remind twice.
 * If sending fails, the mark is taken back and the next run tries again.
 */
async function deliverOnce(appointment, clinic, window) {
  const sentAt = new Date()
  // Still in the reminder window: a visit moved later meanwhile waits for its own turn.
  const claimed = await Appointment.findOneAndUpdate(
    { _id: appointment._id, reminderSentAt: null, status: { $in: OPEN_STATUSES }, startAt: window },
    { $set: { reminderSentAt: sentAt } },
    { returnDocument: 'after' },
  )
  if (!claimed) {
    return false
  }
  let delivered = false
  try {
    delivered = await deliver(claimed, clinic)
  } finally {
    if (!delivered) {
      // Only undo our own mark: a reschedule in the meantime may have reset it already.
      await Appointment.updateOne({ _id: claimed._id, reminderSentAt: sentAt }, { $set: { reminderSentAt: null } })
    }
  }
  return delivered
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
  // Reception may send again later, but not twice at once, nor alongside the scheduler:
  // the mark is taken first, and a reminder sent in the last minute counts as this one.
  const previous = appointment.reminderSentAt
  const sentAt = new Date()
  const claimed = await Appointment.findOneAndUpdate(
    {
      _id: appointment._id,
      status: { $in: OPEN_STATUSES },
      $or: [{ reminderSentAt: null }, { reminderSentAt: { $lt: new Date(sentAt.getTime() - 60_000) } }],
    },
    { $set: { reminderSentAt: sentAt } },
    { returnDocument: 'after' },
  )
  if (!claimed) {
    const current = await Appointment.findById(appointment._id)
    if (current?.reminderSentAt) return current.toSafeObject()
    throw new ApiError(409, 'Only upcoming appointments can be reminded')
  }
  let delivered = false
  try {
    delivered = await deliver(claimed, clinic)
  } finally {
    if (!delivered) {
      await Appointment.updateOne({ _id: claimed._id, reminderSentAt: sentAt }, { $set: { reminderSentAt: previous } })
    }
  }
  if (!delivered) {
    throw new ApiError(400, 'This patient has no email address')
  }
  return claimed.toSafeObject()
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
    const window = { $gt: now, $lte: until }
    const due = await Appointment.find({
      clinicId: clinic._id,
      status: { $in: OPEN_STATUSES },
      reminderSentAt: null,
      startAt: window,
    })
    for (const appointment of due) {
      try {
        if (await deliverOnce(appointment, clinic, window)) sent += 1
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
