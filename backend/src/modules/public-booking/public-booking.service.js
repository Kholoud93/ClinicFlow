import mongoose from 'mongoose'
import { visitToken } from '../../utils/visit-token.js'
import { APPOINTMENT_STATUS, BOOKING_SOURCE } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { clinicNow } from '../../utils/clinic-time.js'
import { openHours, combineDateTime } from '../../utils/hours.js'
import { createAppointment, createTestAppointment, getAvailability, getBookingByReference, getTestAvailability } from '../appointments/appointment.service.js'
import { Appointment } from '../appointments/appointment.model.js'
import { Clinic } from '../clinics/clinic.model.js'
import { withPhoneLock } from './booking-lock.model.js'
import { getPublicClinicBySlug } from '../clinics/clinic.service.js'
import { Doctor, doctorSpecialtyFilter } from '../doctors/doctor.model.js'
import { notifyOnlineBooked, notifyTestBooked } from '../notifications/notification.service.js'
import { Patient } from '../patients/patient.model.js'
import { findOrCreateOnlinePatient } from '../patients/patient.service.js'
import { Service } from '../services/service.model.js'
import { Specialty } from '../specialties/specialty.model.js'
import { saveBookingScreening } from '../screenings/screening.service.js'

export async function getPublicClinic(slug) {
  const clinic = await getPublicClinicBySlug(slug)
  return clinic.toPublicObject()
}

export async function getPublicSpecialties(slug) {
  const clinic = await getPublicClinicBySlug(slug)
  const specialties = await Specialty.find({ clinicId: clinic._id, active: true }).sort({ name: 1 })
  return specialties.map((item) => item.toSafeObject())
}

export async function getPublicDoctors(slug, specialtyId) {
  const clinic = await getPublicClinicBySlug(slug)
  const filter = { clinicId: clinic._id, status: 'active' }
  if (specialtyId) {
    Object.assign(filter, doctorSpecialtyFilter(specialtyId))
  }
  const doctors = await Doctor.find(filter).sort({ lastName: 1, firstName: 1 })
  return doctors.map((item) => item.toPublicObject())
}

export async function getPublicDoctor(slug, doctorId) {
  const clinic = await getPublicClinicBySlug(slug)
  const doctor = await Doctor.findOne({ _id: doctorId, clinicId: clinic._id, status: 'active' })
  if (!doctor) {
    throw new ApiError(404, 'Doctor not found')
  }
  return doctor.toPublicObject()
}

export async function getPublicServices(slug) {
  const clinic = await getPublicClinicBySlug(slug)
  const services = await Service.find({ clinicId: clinic._id, active: true, onSite: { $ne: false } }).sort({ name: 1 })
  // The clinicians' share stays inside the clinic.
  return services.map((item) => {
    const { doctorShare: _hidden, ...rest } = item.toSafeObject()
    return rest
  })
}

// Visit times are stored as clinic-local times, so "already passed" is judged by the clinic's clock.
// combineDateTime rolls times past midnight ('25:00', hours that run into the next day) over.
const hasPassed = (clinic, date, time) => combineDateTime(date, time) <= clinicNow(clinic.timezone)

export async function getPublicSlots(slug, query) {
  const clinic = await getPublicClinicBySlug(slug)
  const slots = await getAvailability(clinic._id, query)
  // An arrival-order day stays open until the clinic closes.
  return slots.filter((slot) => !hasPassed(clinic, query.date, slot.byArrival ? slot.closes : slot.time))
}

/** A service the clinic took off its site can't be booked from it. */
async function assertOnSite(clinic, serviceId) {
  if (!mongoose.isValidObjectId(serviceId)) return
  if (await Service.exists({ _id: serviceId, clinicId: clinic._id, onSite: false })) {
    throw new ApiError(404, 'Service not found')
  }
}

/** With a nationality given, an Egyptian books pound sessions and anyone else dollar ones. */
async function assertCurrencyForNationality(clinic, serviceId, nationalityCode) {
  if (!nationalityCode || !mongoose.isValidObjectId(serviceId)) return
  const service = await Service.findOne({ _id: serviceId, clinicId: clinic._id }).select('currency')
  const wanted = nationalityCode === 'EG' ? 'EGP' : 'USD'
  if (service && (service.currency || 'EGP') !== wanted) {
    throw new ApiError(400, wanted === 'EGP' ? 'This session is for patients from outside Egypt' : 'This session is for patients from Egypt')
  }
}

export async function createPublicBooking(slug, input) {
  const clinic = await getPublicClinicBySlug(slug)
  await assertOnSite(clinic, input.serviceId)
  await assertCurrencyForNationality(clinic, input.serviceId, input.nationalityCode)
  const doctor = mongoose.isValidObjectId(input.doctorId) ? await Doctor.findOne({ _id: input.doctorId, clinicId: clinic._id }).select('byArrival workingHours') : null
  const lastTime = doctor?.byArrival ? openHours(doctor.workingHours, input.date)?.close ?? input.startTime : input.startTime
  if (hasPassed(clinic, input.date, lastTime)) {
    throw new ApiError(400, 'This time has already passed; choose a later one')
  }
  return bookVisit(clinic, input, (patientId) => createAppointment(
    clinic._id,
    {
      patientId,
      doctorId: input.doctorId,
      specialtyId: input.specialtyId,
      serviceId: input.serviceId,
      date: input.date,
      startTime: input.startTime,
      notes: input.reason || '',
      status: APPOINTMENT_STATUS.PENDING,
    },
    {
      createdBy: null,
      source: BOOKING_SOURCE.ONLINE,
    },
  ), (appointment) => notifyOnlineBooked(clinic._id, { ...appointment, _id: appointment.id }))
}

export async function getPublicTestSlots(slug, query) {
  const clinic = await getPublicClinicBySlug(slug)
  const slots = await getTestAvailability(clinic._id, query)
  return slots.filter((slot) => !hasPassed(clinic, query.date, slot.time))
}

export async function createPublicTestBooking(slug, input) {
  const clinic = await getPublicClinicBySlug(slug)
  await assertOnSite(clinic, input.serviceId)
  if (hasPassed(clinic, input.date, input.startTime)) {
    throw new ApiError(400, 'This time has already passed; choose a later one')
  }
  return bookVisit(
    clinic,
    input,
    (patientId) => createTestAppointment(
      clinic._id,
      { patientId, serviceId: input.serviceId, date: input.date, startTime: input.startTime, notes: input.reason || '' },
      { source: BOOKING_SOURCE.ONLINE },
    ),
    // After the hold is let go: the desk's notice doesn't keep other bookings waiting.
    (appointment) => notifyTestBooked(clinic._id, { ...appointment, _id: appointment.id }),
  )
}

/** Opens (or finds) the visitor's file, books the visit, and answers with only what the visitor typed. */
async function bookVisit(clinic, input, book, afterBooked = null) {
  // One online booking at a time per phone number: a second one (a double submit, another
  // tab) can't find a file this one just opened and book on it while this one may still
  // remove it. Bookings for other numbers never share a file, so they don't wait.
  const { patient, appointment } = await withPhoneLock(
    clinic._id,
    input.phone,
    async () => {
      const patient = await findOrCreateOnlinePatient(clinic._id, {
        firstName: input.firstName,
        lastName: input.lastName,
        phone: input.phone,
        email: input.email || '',
        dateOfBirth: input.dateOfBirth,
        gender: input.gender,
        nationality: input.nationality || '',
      })
      try {
        return { patient, appointment: await book(patient._id.toString()) }
      } catch (error) {
        // A refused booking (slot just taken, outside hours) leaves no new file behind,
        // unless a visit was booked on it meanwhile (by the desk).
        if (patient.$locals.justCreated && !(await Appointment.exists({ clinicId: clinic._id, patientId: patient._id }))) {
          await Patient.deleteOne({ _id: patient._id, clinicId: clinic._id })
        }
        throw error
      }
    },
  )

  if (!patient.$locals?.justCreated) {
    await Appointment.updateOne({ _id: appointment.id, clinicId: clinic._id }, { $set: { detailsLocked: true } })
  }
  if (afterBooked) await afterBooked(appointment)

  if (input.screening) {
    // The booking stands even if the test can't be kept.
    await saveBookingScreening(clinic, patient._id, appointment.id, input.screening).catch((error) => console.error(`[booking] could not keep the site test for ${appointment.id}: ${error.message}`))
  }

  return {
    reference: appointment.bookingReference,
    // The visitor may have typed the phone and name of a patient already on file:
    // never hand back that file's id or its visit page link (it shows and edits the file's details).
    appointment: {
      id: appointment.id,
      clinicId: appointment.clinicId,
      doctorId: appointment.doctorId,
      specialtyId: appointment.specialtyId,
      serviceId: appointment.serviceId,
      date: appointment.date,
      startTime: appointment.startTime,
      endTime: appointment.endTime,
      status: appointment.status,
      source: appointment.source,
      mode: appointment.mode,
      bookingReference: appointment.bookingReference,
    },
    // The visit page link; on a file already on record that page leaves the file's details out.
    visitToken: visitToken(appointment.id),
    clinic: clinic.toPublicObject(),
    // Only what the visitor typed: never details from a file already on record.
    patient: {
      firstName: input.firstName,
      lastName: input.lastName,
      phone: input.phone,
      email: input.email || '',
    },
  }
}

export async function getPublicBookingConfirmation(reference) {
  const appointment = await getBookingByReference(reference)
  const [clinic, doctor] = await Promise.all([
    Clinic.findById(appointment.clinicId),
    Doctor.findById(appointment.doctorId),
  ])

  if (!clinic) {
    throw new ApiError(404, 'Clinic not found')
  }

  return {
    reference: appointment.bookingReference,
    status: appointment.status,
    source: appointment.source,
    date: appointment.date,
    startTime: appointment.startTime,
    endTime: appointment.endTime,
    mode: appointment.mode,
    clinic: clinic.toPublicObject(),
    doctor: doctor ? doctor.toPublicObject() : null,
  }
}
