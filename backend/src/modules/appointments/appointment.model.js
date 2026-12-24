import mongoose from 'mongoose'
import { APPOINTMENT_MODE, APPOINTMENT_STATUS, BOOKING_SOURCE, DEPARTMENTS, PAYMENT_METHODS, VISIT_TYPES } from '../../constants/roles.js'
import { visitToken } from '../../utils/visit-token.js'

/** How many of a visit's pulses its patient's packages covered. */
export function pulsesFromPackages(appointment) {
  return (appointment.pulseDraws ?? []).reduce((sum, draw) => sum + draw.pulses, 0)
}

const appointmentSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true, index: true },
    patientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', required: true },
    doctorId: { type: mongoose.Schema.Types.ObjectId, ref: 'Doctor', required: true },
    specialtyId: { type: mongoose.Schema.Types.ObjectId, ref: 'Specialty', required: true },
    serviceId: { type: mongoose.Schema.Types.ObjectId, ref: 'Service', required: true },
    department: { type: String, enum: DEPARTMENTS, required: true },
    date: { type: String, required: true },
    startTime: { type: String, required: true },
    endTime: { type: String, required: true },
    startAt: { type: Date, required: true },
    endAt: { type: Date, required: true },
    status: {
      type: String,
      enum: Object.values(APPOINTMENT_STATUS),
      default: APPOINTMENT_STATUS.PENDING,
    },
    source: {
      type: String,
      enum: Object.values(BOOKING_SOURCE),
      required: true,
    },
    notes: { type: String, default: '' },
    mode: { type: String, enum: Object.values(APPOINTMENT_MODE), default: APPOINTMENT_MODE.IN_PERSON },
    // First visit, follow-up or session ('' on visits booked before this existed).
    visitType: { type: String, enum: ['', ...VISIT_TYPES], default: '' },
    // Booked for the day with a clinician who sees patients in arrival order: no set hour.
    byArrival: { type: Boolean, default: false },
    meetingUrl: { type: String, default: '', trim: true },
    // Appointments booked together as a recurring series share this id.
    seriesId: { type: mongoose.Schema.Types.ObjectId, default: null, index: true },
    reminderSentAt: { type: Date, default: null },
    // When the front desk last sent a WhatsApp reminder by hand (wa.me), so others can see it was done.
    whatsappRemindedAt: { type: Date, default: null },
    // When the desk sent a website booking its confirmation message.
    confirmationSentAt: { type: Date, default: null },
    // Cancelled because the clinician called off the whole day, and when the desk messaged the patient about it.
    absenceCancelledAt: { type: Date, default: null },
    // Booked from the site onto a file already on record: its visit page link never shows
    // or edits that file's details, since anyone can type a known phone number.
    detailsLocked: { type: Boolean, default: false },
    // Raised when the visit moves to another patient: the link sent before stops working.
    linkVersion: { type: Number, default: 0 },
    absenceMessagedAt: { type: Date, default: null },
    // The status the visit had before the day was called off (to bring it back), and when the desk closed its message.
    absencePrevStatus: { type: String, default: '' },
    absenceClosedAt: { type: Date, default: null },
    // The day was taken back but this visit's time had been booked meanwhile, so it stayed
    // cancelled: still on the desk's list to message, no longer counted as a day called off.
    absenceTakenBackAt: { type: Date, default: null },
    // A test booked without picking a clinician: filed under one of its specialty, but it
    // doesn't take that clinician's time until the clinic moves it to whoever runs it.
    filedOnly: { type: Boolean, default: false },
    // When the clinician wants to see the patient again after this visit (YYYY-MM-DD).
    followUpOn: { type: String, default: '' },
    // The desk messaged the patient about it, or closed it (booked elsewhere, not coming back...).
    followUpContactedAt: { type: Date, default: null },
    followUpClosedAt: { type: Date, default: null },
    // When the patient checked in, went in and came out (clinic visit flow).
    arrivedAt: { type: Date, default: null },
    // Seen in arrival order: the patient's number on the clinician's day, given once
    // on arrival and kept, so the number they were told never changes.
    arrivalNumber: { type: Number, default: null },
    startedAt: { type: Date, default: null },
    finishedAt: { type: Date, default: null },
    patientPackageId: { type: mongoose.Schema.Types.ObjectId, ref: 'PatientPackage', default: null },
    // Money the patient paid ahead to hold the booking. It sits in their balance
    // (a CreditEntry for this visit) until the visit's invoice uses it.
    deposit: {
      type: new mongoose.Schema({
        amount: { type: Number, required: true, min: 0.01 },
        method: { type: String, enum: PAYMENT_METHODS, required: true },
        paidOn: { type: String, required: true },
      }, { _id: false }),
      default: null,
    },
    // Pulses used in a pulse-charged session (laser), as read off the device, and
    // how many each of the patient's pulse packages gave. The rest is billed.
    pulses: { type: Number, default: null, min: 0 },
    pulseDraws: {
      type: [{
        enrollmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'PatientPackage', required: true },
        pulses: { type: Number, required: true, min: 1 },
        _id: false,
      }],
      default: [],
    },
    // Who pays: the patient (cash) or a contract (insurer, company, syndicate) with the patient paying the rest.
    payer: { type: String, enum: ['cash', 'contract'], default: 'cash' },
    contractId: { type: mongoose.Schema.Types.ObjectId, ref: 'Contract', default: null },
    // The insurer's approval for this visit, when its contract asks for one.
    approvalNumber: { type: String, default: '', trim: true },
    bookingReference: { type: String, required: true, unique: true },
    createdBy: { type: mongoose.Schema.Types.ObjectId, ref: 'User', default: null },
    // The booking's id in the system it was imported from (e.g. "dentolize:123"), so it is never brought in twice.
    sourceId: { type: String, default: undefined },
    // Held for a moment while the visit is being invoiced, so it is never billed twice.
    billingLockUntil: { type: Date, default: null, select: false },
    // Held for a moment while the visit is being changed (see withVisitLock).
    changeLockUntil: { type: Date, default: null, select: false },
  },
  { timestamps: true },
)

appointmentSchema.index({ clinicId: 1, doctorId: 1, startAt: 1, endAt: 1 })
appointmentSchema.index({ clinicId: 1, date: 1, status: 1 })
appointmentSchema.index({ clinicId: 1, department: 1, date: 1 })
appointmentSchema.index({ clinicId: 1, patientId: 1, createdAt: -1 })
// The platform's activity view: when each clinic last booked anything.
appointmentSchema.index({ clinicId: 1, createdAt: -1 })
appointmentSchema.index({ clinicId: 1, status: 1, reminderSentAt: 1, startAt: 1 })
appointmentSchema.index({ clinicId: 1, absenceCancelledAt: 1, date: 1 }, { partialFilterExpression: { absenceCancelledAt: { $type: 'date' } } })
appointmentSchema.index({ clinicId: 1, followUpOn: 1 }, { partialFilterExpression: { followUpOn: { $gt: '' } } })
appointmentSchema.index({ clinicId: 1, doctorId: 1, date: 1, arrivalNumber: -1 }, { partialFilterExpression: { arrivalNumber: { $type: 'number' } } })
appointmentSchema.index({ clinicId: 1, sourceId: 1 }, { unique: true, partialFilterExpression: { sourceId: { $type: 'string' } } })

appointmentSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    clinicId: this.clinicId.toString(),
    patientId: this.patientId.toString(),
    doctorId: this.doctorId.toString(),
    specialtyId: this.specialtyId.toString(),
    serviceId: this.serviceId.toString(),
    department: this.department,
    date: this.date,
    startTime: this.startTime,
    endTime: this.endTime,
    startAt: this.startAt,
    endAt: this.endAt,
    status: this.status,
    source: this.source,
    notes: this.notes,
    mode: this.mode,
    visitType: this.visitType || '',
    byArrival: Boolean(this.byArrival),
    filedOnly: Boolean(this.filedOnly),
    meetingUrl: this.meetingUrl,
    seriesId: this.seriesId ? this.seriesId.toString() : null,
    reminderSentAt: this.reminderSentAt,
    whatsappRemindedAt: this.whatsappRemindedAt,
    confirmationSentAt: this.confirmationSentAt,
    absenceCancelledAt: this.absenceCancelledAt ?? null,
    absenceMessagedAt: this.absenceMessagedAt ?? null,
    followUpOn: this.followUpOn ?? '',
    followUpContactedAt: this.followUpContactedAt ?? null,
    followUpClosedAt: this.followUpClosedAt ?? null,
    arrivedAt: this.arrivedAt,
    startedAt: this.startedAt,
    finishedAt: this.finishedAt,
    patientPackageId: this.patientPackageId ? this.patientPackageId.toString() : null,
    pulses: this.pulses ?? null,
    pulsesFromPackages: pulsesFromPackages(this),
    payer: this.payer ?? 'cash',
    contractId: this.contractId ? this.contractId.toString() : null,
    approvalNumber: this.approvalNumber ?? '',
    deposit: this.deposit?.amount ? { amount: this.deposit.amount, method: this.deposit.method, paidOn: this.deposit.paidOn } : null,
    bookingReference: this.bookingReference,
    // For the patient's own page about this visit (/v/<token>).
    visitToken: visitToken(this._id, this.linkVersion ?? 0),
    createdBy: this.createdBy ? this.createdBy.toString() : null,
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  }
}

export const Appointment = mongoose.model('Appointment', appointmentSchema)
