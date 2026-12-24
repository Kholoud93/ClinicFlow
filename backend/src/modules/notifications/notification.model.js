import mongoose from 'mongoose'

export const NOTIFICATION_TYPES = ['patient-arrived', 'session-started', 'session-finished', 'patient-confirmed', 'patient-cancelled', 'doctor-absent', 'doctor-back', 'test-booked', 'patient-assigned', 'online-booked']

// In-app notices for one member of a clinic, e.g. "your patient has arrived".
const notificationSchema = new mongoose.Schema(
  {
    clinicId: { type: mongoose.Schema.Types.ObjectId, ref: 'Clinic', required: true },
    userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
    type: { type: String, enum: NOTIFICATION_TYPES, required: true },
    appointmentId: { type: mongoose.Schema.Types.ObjectId, ref: 'Appointment', default: null },
    // So a notice can open the patient's file (e.g. a finished session, for the front desk).
    patientId: { type: mongoose.Schema.Types.ObjectId, ref: 'Patient', default: null },
    patientName: { type: String, default: '' },
    doctorName: { type: String, default: '' },
    // The booked service's name, for notices about a test booked from the site.
    serviceName: { type: String, default: '' },
    // Who made the change, for notices like a patient handed to a clinician.
    byName: { type: String, default: '' },
    // The visit's day and time, for notices about a booking (e.g. the patient cancelled it).
    visitDate: { type: String, default: '' },
    visitTime: { type: String, default: '' },
    // How many visits a notice covers (e.g. the visits cancelled when a clinician called off a day).
    count: { type: Number, default: 0 },
    readAt: { type: Date, default: null },
  },
  { timestamps: true },
)

notificationSchema.index({ clinicId: 1, userId: 1, createdAt: -1 })
// Old notices are removed after 30 days.
notificationSchema.index({ createdAt: 1 }, { expireAfterSeconds: 30 * 24 * 60 * 60 })

notificationSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    type: this.type,
    appointmentId: this.appointmentId ? this.appointmentId.toString() : null,
    patientId: this.patientId ? this.patientId.toString() : null,
    patientName: this.patientName,
    doctorName: this.doctorName,
    serviceName: this.serviceName ?? '',
    byName: this.byName ?? '',
    visitDate: this.visitDate ?? '',
    visitTime: this.visitTime ?? '',
    count: this.count ?? 0,
    read: Boolean(this.readAt),
    createdAt: this.createdAt,
  }
}

export const Notification = mongoose.model('Notification', notificationSchema)
