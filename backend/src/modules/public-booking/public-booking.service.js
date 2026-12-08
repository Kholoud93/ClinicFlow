import { APPOINTMENT_STATUS, BOOKING_SOURCE } from '../../constants/roles.js'
import { ApiError } from '../../utils/api-error.js'
import { clinicNow } from '../../utils/clinic-time.js'
import { createAppointment, getAvailability, getBookingByReference } from '../appointments/appointment.service.js'
import { Clinic } from '../clinics/clinic.model.js'
import { getPublicClinicBySlug } from '../clinics/clinic.service.js'
import { Doctor, doctorSpecialtyFilter } from '../doctors/doctor.model.js'
import { findOrCreateOnlinePatient } from '../patients/patient.service.js'
import { Service } from '../services/service.model.js'
import { Specialty } from '../specialties/specialty.model.js'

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
  const services = await Service.find({ clinicId: clinic._id, active: true }).sort({ name: 1 })
  return services.map((item) => item.toSafeObject())
}

// Visit times are stored as clinic-local times, so "already passed" is judged by the clinic's clock.
const hasPassed = (clinic, date, time) => new Date(`${date}T${time}:00.000Z`) <= clinicNow(clinic.timezone)

export async function getPublicSlots(slug, query) {
  const clinic = await getPublicClinicBySlug(slug)
  const slots = await getAvailability(clinic._id, query)
  return slots.filter((slot) => !hasPassed(clinic, query.date, slot.time))
}

export async function createPublicBooking(slug, input) {
  const clinic = await getPublicClinicBySlug(slug)
  if (hasPassed(clinic, input.date, input.startTime)) {
    throw new ApiError(400, 'This time has already passed; choose a later one')
  }
  const patient = await findOrCreateOnlinePatient(clinic._id, {
    firstName: input.firstName,
    lastName: input.lastName,
    phone: input.phone,
    email: input.email || '',
    dateOfBirth: input.dateOfBirth,
    gender: input.gender,
  })

  const appointment = await createAppointment(
    clinic._id,
    {
      patientId: patient._id.toString(),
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
  )

  return {
    reference: appointment.bookingReference,
    appointment,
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
