import { APPOINTMENT_STATUS, CLINIC_ROLE, MEMBERSHIP_STATUS } from '../../constants/roles.js'
import { Doctor } from '../doctors/doctor.model.js'
import { Membership } from '../memberships/membership.model.js'
import { Patient } from '../patients/patient.model.js'
import { Service } from '../services/service.model.js'
import { User } from '../users/user.model.js'
import { sendPush } from '../push/push.service.js'
import { time12 } from '../../utils/time12.js'
import { Notification } from './notification.model.js'

const name = (person) => (person ? `${person.firstName ?? ''} ${person.lastName ?? ''}`.trim() : '')

/**
 * The member account behind a clinician profile: its link, or a member with the same email.
 * An invited member who has not signed in yet still gets the notice, to read on first sign-in.
 */
async function clinicianUserId(clinicId, doctor) {
  if (doctor.userId) return doctor.userId
  if (!doctor.email) return null
  const user = await User.findOne({ email: doctor.email.toLowerCase() }).select('_id')
  if (!user) return null
  const member = await Membership.exists({ clinicId, userId: user._id, status: { $in: [MEMBERSHIP_STATUS.ACTIVE, MEMBERSHIP_STATUS.INVITED] } })
  return member ? user._id : null
}

const PUSH_TEXT = {
  ar: {
    'patient-arrived': (patient) => ['وصل مريض', `${patient} وصل ومستني دخول الجلسة.`],
    'session-started': (patient, doctor) => ['دخل الجلسة', `${patient} دخل الجلسة مع ${doctor}.`],
    'session-finished': (patient, doctor) => ['خلصت الجلسة', `خلصت جلسة ${patient} مع ${doctor}. تقدر تدخّل اللي بعده.`],
  },
  en: {
    'patient-arrived': (patient) => ['Patient arrived', `${patient} is here and waiting to go in.`],
    'session-started': (patient, doctor) => ['Session started', `${patient} went in with ${doctor}.`],
    'session-finished': (patient, doctor) => ['Session finished', `${patient}'s session with ${doctor} is done. You can call the next patient.`],
  },
}

/** The push notice for a visit step, in each device's language; it opens the same page as the bell's notice. */
const pushText = (type, patient, doctor, appointment) => (language) => {
  const [title, body] = (PUSH_TEXT[language] ?? PUSH_TEXT.ar)[type](patient, doctor)
  const url = type === 'session-finished' ? `/app/patients/${appointment.patientId}` : `/app/appointments/${appointment._id}`
  return { title, body, url, tag: `${type}:${appointment._id}` }
}

const TYPE_FOR_STATUS = {
  [APPOINTMENT_STATUS.ARRIVED]: 'patient-arrived',
  [APPOINTMENT_STATUS.IN_SESSION]: 'session-started',
  [APPOINTMENT_STATUS.COMPLETED]: 'session-finished',
}

/**
 * Tells the right people about a step in a visit:
 * - the patient arrived: the clinician seeing them;
 * - the session started or finished: the front desk, so they can call the next patient;
 *   a clinic with no active front desk account tells its owner and admins instead.
 * The member who made the change is never notified of it.
 */
export async function notifyVisitStep(clinicId, appointment, status, actorId) {
  const type = TYPE_FOR_STATUS[status]
  if (!type) return
  try {
    const [patient, doctor] = await Promise.all([
      Patient.findOne({ _id: appointment.patientId, clinicId }).select('firstName lastName'),
      Doctor.findOne({ _id: appointment.doctorId, clinicId }).select('firstName lastName userId email'),
    ])
    let recipients = []
    if (type === 'patient-arrived') {
      const userId = doctor ? await clinicianUserId(clinicId, doctor) : null
      if (userId) recipients = [userId]
    } else {
      let desk = await Membership.find({ clinicId, role: CLINIC_ROLE.RECEPTIONIST, status: MEMBERSHIP_STATUS.ACTIVE }).select('userId')
      if (!desk.length) {
        desk = await Membership.find({ clinicId, role: { $in: [CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN] }, status: MEMBERSHIP_STATUS.ACTIVE }).select('userId')
      }
      recipients = desk.map((item) => item.userId)
    }
    recipients = recipients.filter((id) => String(id) !== String(actorId ?? ''))
    if (!recipients.length) return
    await Notification.insertMany(
      recipients.map((userId) => ({
        clinicId,
        userId,
        type,
        appointmentId: appointment._id,
        patientId: appointment.patientId,
        patientName: name(patient),
        doctorName: name(doctor),
      })),
    )
    // Also to members' phones and computers, for when the app is closed. Not awaited: the
    // status change answers right away.
    void sendPush(recipients, pushText(type, name(patient), name(doctor), appointment))
  } catch (error) {
    // A missed notice must never undo the status change.
    console.error(`[notifications] could not save visit notice: ${error.message}`)
  }
}

const CHOICE_TEXT = {
  ar: {
    'patient-confirmed': (patient, doctor, date, time) => ['المريض أكد ميعاده', `${patient} أكد ميعاده مع ${doctor} يوم ${date} الساعة ${time12(time)}.`],
    'patient-cancelled': (patient, doctor, date, time) => ['المريض لغى ميعاده', `${patient} لغى ميعاده مع ${doctor} يوم ${date} الساعة ${time12(time)}.`],
  },
  en: {
    'patient-confirmed': (patient, doctor, date, time) => ['Patient confirmed', `${patient} confirmed their visit with ${doctor} on ${date} at ${time12(time, 'en')}.`],
    'patient-cancelled': (patient, doctor, date, time) => ['Patient cancelled', `${patient} cancelled their visit with ${doctor} on ${date} at ${time12(time, 'en')}.`],
  },
}

/**
 * The patient confirmed or cancelled a visit from their own visit page: tells the
 * clinician seeing them and the front desk (owner and admins when there is none).
 */
export async function notifyPatientChoice(clinicId, appointment, type) {
  try {
    const [patient, doctor] = await Promise.all([
      Patient.findOne({ _id: appointment.patientId, clinicId }).select('firstName lastName'),
      Doctor.findOne({ _id: appointment.doctorId, clinicId }).select('firstName lastName userId email'),
    ])
    let desk = await Membership.find({ clinicId, role: CLINIC_ROLE.RECEPTIONIST, status: MEMBERSHIP_STATUS.ACTIVE }).select('userId')
    if (!desk.length) {
      desk = await Membership.find({ clinicId, role: { $in: [CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN] }, status: MEMBERSHIP_STATUS.ACTIVE }).select('userId')
    }
    const clinician = doctor ? await clinicianUserId(clinicId, doctor) : null
    const recipients = [...new Set([clinician, ...desk.map((item) => item.userId)].filter(Boolean).map(String))]
    if (!recipients.length) return
    await Notification.insertMany(
      recipients.map((userId) => ({
        clinicId,
        userId,
        type,
        appointmentId: appointment._id,
        patientId: appointment.patientId,
        patientName: name(patient),
        doctorName: name(doctor),
        visitDate: appointment.date,
        visitTime: appointment.startTime,
      })),
    )
    void sendPush(recipients, (language) => {
      const [title, body] = (CHOICE_TEXT[language] ?? CHOICE_TEXT.ar)[type](name(patient), name(doctor), appointment.date, appointment.startTime)
      return { title, body, url: `/app/appointments/${appointment._id}`, tag: `${type}:${appointment._id}` }
    })
  } catch (error) {
    // A missed notice must never undo what the patient did.
    console.error(`[notifications] could not save the patient's choice: ${error.message}`)
  }
}

const TEST_TEXT = {
  ar: (patient, test, date, time) => ['حجز اختبار من الموقع', `${patient} حجز ${test} يوم ${date} الساعة ${time12(time)}.`],
  en: (patient, test, date, time) => ['Test booked online', `${patient} booked ${test} on ${date} at ${time12(time, 'en')}.`],
}

/**
 * Someone booked a test from the clinic's site: tells the clinician it was filed under
 * (the owner and admins when that clinician has no account).
 */
export async function notifyTestBooked(clinicId, appointment) {
  try {
    const [patient, doctor, service] = await Promise.all([
      Patient.findOne({ _id: appointment.patientId, clinicId }).select('firstName lastName'),
      Doctor.findOne({ _id: appointment.doctorId, clinicId }).select('firstName lastName userId email'),
      Service.findOne({ _id: appointment.serviceId, clinicId }).select('name'),
    ])
    const clinician = doctor ? await clinicianUserId(clinicId, doctor) : null
    let recipients = clinician ? [String(clinician)] : []
    if (!recipients.length) {
      const heads = await Membership.find({ clinicId, role: { $in: [CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN] }, status: MEMBERSHIP_STATUS.ACTIVE }).select('userId')
      recipients = [...new Set(heads.map((item) => String(item.userId)))]
    }
    if (!recipients.length) return
    const test = service?.name ?? ''
    await Notification.insertMany(
      recipients.map((userId) => ({
        clinicId,
        userId,
        type: 'test-booked',
        appointmentId: appointment._id,
        patientId: appointment.patientId,
        patientName: name(patient),
        doctorName: name(doctor),
        serviceName: test,
        visitDate: appointment.date,
        visitTime: appointment.startTime,
      })),
    )
    void sendPush(recipients, (language) => {
      const [title, body] = (TEST_TEXT[language] ?? TEST_TEXT.ar)(name(patient), test, appointment.date, appointment.startTime)
      return { title, body, url: `/app/appointments/${appointment._id}`, tag: `test-booked:${appointment._id}` }
    })
  } catch (error) {
    // A missed notice must never undo the booking.
    console.error(`[notifications] could not save the test booking notice: ${error.message}`)
  }
}

const ONLINE_TEXT = {
  ar: (patient, doctor, date, time) => ['حجز جديد من الموقع', `${patient} حجز مع ${doctor} يوم ${date} الساعة ${time12(time)}. ابعتله رسالة تأكيد.`],
  en: (patient, doctor, date, time) => ['New website booking', `${patient} booked with ${doctor} on ${date} at ${time12(time, 'en')}. Send them a confirmation.`],
}

/**
 * A patient booked a visit on the clinic's website: tells the front desk, who confirm it
 * with the patient. A clinic with no active front desk account tells its owner and admins.
 */
export async function notifyOnlineBooked(clinicId, appointment) {
  try {
    const [patient, doctor] = await Promise.all([
      Patient.findOne({ _id: appointment.patientId, clinicId }).select('firstName lastName'),
      Doctor.findOne({ _id: appointment.doctorId, clinicId }).select('firstName lastName'),
    ])
    let members = await Membership.find({ clinicId, role: CLINIC_ROLE.RECEPTIONIST, status: MEMBERSHIP_STATUS.ACTIVE }).select('userId')
    if (!members.length) {
      members = await Membership.find({ clinicId, role: { $in: [CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN] }, status: MEMBERSHIP_STATUS.ACTIVE }).select('userId')
    }
    const recipients = [...new Set(members.map((item) => String(item.userId)))]
    if (!recipients.length) return
    await Notification.insertMany(
      recipients.map((userId) => ({
        clinicId,
        userId,
        type: 'online-booked',
        appointmentId: appointment._id,
        patientId: appointment.patientId,
        patientName: name(patient),
        doctorName: name(doctor),
        visitDate: appointment.date,
        visitTime: appointment.startTime,
      })),
    )
    void sendPush(recipients, (language) => {
      const [title, body] = (ONLINE_TEXT[language] ?? ONLINE_TEXT.ar)(name(patient), name(doctor), appointment.date, appointment.startTime)
      return { title, body, url: '/app?confirm=1', tag: `online-booked:${appointment._id}` }
    })
  } catch (error) {
    // A missed notice must never undo the booking.
    console.error(`[notifications] could not save the website booking notice: ${error.message}`)
  }
}

const ASSIGNED_TEXT = {
  ar: (patient, by) => ['مريض جديد ليك', by ? `${by} بعتلك ${patient} على فريق علاجه.` : `اتضاف ${patient} لفريقك العلاجي.`],
  en: (patient, by) => ['New patient for you', by ? `${by} added ${patient} to your care.` : `${patient} was added to your care.`],
}

/**
 * A patient was put in a clinician's care (their primary doctor or therapist): tells
 * that clinician. The member who made the change is not told about their own choice.
 */
export async function notifyPatientAssigned(clinicId, { patientId, doctorIds, actorId }) {
  try {
    const ids = [...new Set(doctorIds.filter(Boolean).map(String))]
    if (!ids.length) return
    const [patient, doctors, actor] = await Promise.all([
      Patient.findOne({ _id: patientId, clinicId }).select('firstName lastName'),
      Doctor.find({ _id: { $in: ids }, clinicId }).select('firstName lastName userId email'),
      actorId ? User.findById(actorId).select('fullName') : null,
    ])
    if (!patient) return
    const users = await Promise.all(doctors.map((doctor) => clinicianUserId(clinicId, doctor)))
    const recipients = [...new Set(users.filter(Boolean).map(String))].filter((id) => id !== String(actorId ?? ''))
    if (!recipients.length) return
    const by = actor?.fullName ?? ''
    await Notification.insertMany(
      recipients.map((userId) => ({ clinicId, userId, type: 'patient-assigned', patientId: patient._id, patientName: name(patient), byName: by })),
    )
    void sendPush(recipients, (language) => {
      const [title, body] = (ASSIGNED_TEXT[language] ?? ASSIGNED_TEXT.ar)(name(patient), by)
      return { title, body, url: `/app/patients/${patient._id}`, tag: `patient-assigned:${patient._id}` }
    })
  } catch (error) {
    // A missed notice must never undo the change to the file.
    console.error(`[notifications] could not save the new patient notice: ${error.message}`)
  }
}

/**
 * A clinician called off a day: tells the front desk (owner and admins when there
 * is none) so they message the patients. The clinician who did it is not told.
 */
export async function notifyDoctorAbsent(clinicId, { doctorId, date, count, actorId, back = false }) {
  try {
    const doctor = await Doctor.findOne({ _id: doctorId, clinicId }).select('firstName lastName')
    let desk = await Membership.find({ clinicId, role: CLINIC_ROLE.RECEPTIONIST, status: MEMBERSHIP_STATUS.ACTIVE }).select('userId')
    if (!desk.length) {
      desk = await Membership.find({ clinicId, role: { $in: [CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN] }, status: MEMBERSHIP_STATUS.ACTIVE }).select('userId')
    }
    const recipients = [...new Set(desk.map((item) => String(item.userId)))].filter((id) => id !== String(actorId ?? ''))
    if (!recipients.length) return
    await Notification.insertMany(
      recipients.map((userId) => ({ clinicId, userId, type: back ? 'doctor-back' : 'doctor-absent', doctorName: name(doctor), visitDate: date, count })),
    )
    if (back) {
      void sendPush(recipients, (language) => ({
        title: language === 'en' ? 'Clinician back on that day' : 'الدكتور رجع في اعتذاره',
        body: language === 'en'
          ? `${name(doctor)} will be in on ${date} after all. ${count} visits are booked again; let the patients know.`
          : `${name(doctor)} هيحضر يوم ${date}. رجع ${count} ميعاد، بلّغ المرضى.`,
        url: '/app/appointments',
        tag: `doctor-back:${doctorId}:${date}`,
      }))
      return
    }
    void sendPush(recipients, (language) => ({
      title: language === 'en' ? 'Clinician off today' : 'الدكتور اعتذر عن يوم',
      body: language === 'en'
        ? `${name(doctor)} called off ${date}. ${count} visits were cancelled; message the patients.`
        : `${name(doctor)} اعتذر عن يوم ${date}. اتلغى ${count} ميعاد، ابعت للمرضى.`,
      url: '/app/appointments?absent=1',
      tag: `doctor-absent:${doctorId}:${date}`,
    }))
  } catch (error) {
    console.error(`[notifications] could not save the day-off notice: ${error.message}`)
  }
}

export async function listNotifications(clinicId, userId) {
  const items = await Notification.find({ clinicId, userId }).sort({ createdAt: -1, _id: -1 }).limit(30)
  return items.map((item) => item.toSafeObject())
}

export async function markAllRead(clinicId, userId) {
  await Notification.updateMany({ clinicId, userId, readAt: null }, { $set: { readAt: new Date() } })
  return listNotifications(clinicId, userId)
}
