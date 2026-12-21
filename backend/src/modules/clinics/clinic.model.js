import { SPECIALTY_TOOLS } from '../specialty-tools/specialty-tools.constants.js'
import mongoose from 'mongoose'
import { LEGACY_PLANS, PLANS } from '../../constants/plans.js'
import { CLINIC_TYPE, CLINIC_TYPES } from '../../constants/clinic-types.js'
import { CLINIC_STATUS } from '../../constants/roles.js'
import { defaultWorkingHours } from '../../utils/hours.js'

export const CLINIC_STRUCTURES = ['clinic', 'complex']

/** How a clinic's price differs from its list fee. */
export const DISCOUNT_MODES = ['none', 'first-percent', 'every-percent', 'first-price']

/** How a clinic paid the platform. Empty on older entries. */
export const SUBSCRIPTION_PAYMENT_METHODS = ['cash', 'instapay', 'vodafone-cash', 'bank-transfer']

export const SUBSCRIPTION_STATUS = {
  ACTIVE: 'active',
  TRIAL: 'trial',
  PAST_DUE: 'past_due',
  CANCELLED: 'cancelled',
}

const workingHourSchema = new mongoose.Schema(
  {
    day: { type: Number, min: 0, max: 6, required: true },
    enabled: { type: Boolean, default: true },
    start: { type: String, required: true },
    end: { type: String, required: true },
  },
  { _id: false },
)

const clinicSchema = new mongoose.Schema(
  {
    name: { type: String, required: true, trim: true },
    slug: { type: String, required: true, unique: true, lowercase: true, trim: true },
    type: { type: String, enum: CLINIC_TYPES, default: CLINIC_TYPE.GENERAL, required: true },
    // A single clinic, or a medical complex with several specialties under one roof.
    structure: { type: String, enum: CLINIC_STRUCTURES, default: 'clinic' },
    description: { type: String, default: '', trim: true },
    // The name in Arabic, for messages to patients; empty: the name as it is.
    nameAr: { type: String, default: '', trim: true },
    logo: { type: String, default: '' },
    // Where each part of a prescription is written on the clinic's printed pad, in percent of
    // the page (x from the left, y from the top). Null until the pad is first laid out.
    prescriptionPadLayout: { type: mongoose.Schema.Types.Mixed, default: null, select: false },
    phone: { type: String, required: true, trim: true },
    email: { type: String, required: true, lowercase: true, trim: true },
    website: { type: String, default: '', trim: true },
    address: { type: String, required: true, trim: true },
    area: { type: String, default: '', trim: true },
    buildingNumber: { type: String, default: '', trim: true },
    mapsUrl: { type: String, default: '', trim: true },
    city: { type: String, required: true, trim: true },
    country: { type: String, required: true, trim: true },
    timezone: { type: String, default: 'Africa/Cairo' },
    // The public demo on the login page. Only the demo builder sets it, and the
    // demo is found and removed by it, never by name.
    isPublicDemo: { type: Boolean, default: false, index: true },
    status: {
      type: String,
      enum: Object.values(CLINIC_STATUS),
      default: CLINIC_STATUS.ACTIVE,
    },
    plan: {
      type: String,
      enum: [...PLANS, ...LEGACY_PLANS],
      default: 'yearly',
    },
    // The price of one billing cycle: per month on the monthly plan, per year on the yearly one.
    annualFee: { type: Number, default: 0, min: 0 },
    subscriptionStatus: {
      type: String,
      enum: Object.values(SUBSCRIPTION_STATUS),
      default: SUBSCRIPTION_STATUS.TRIAL,
    },
    subscriptionStartsAt: { type: Date, default: Date.now },
    subscriptionEndsAt: { type: Date, default: null },
    workingHours: {
      type: [workingHourSchema],
      default: () => defaultWorkingHours(),
    },
    reminders: {
      enabled: { type: Boolean, default: true },
      hoursBefore: { type: Number, default: 24, min: 1, max: 72 },
      // Email the patient when one of their upcoming appointments is cancelled.
      cancellationEmail: { type: Boolean, default: true },
    },
    // Per-role access the clinic has changed from the defaults (role → permission keys).
    rolePermissions: { type: Map, of: [String], default: undefined },
    // The waiting-room screen's secret link, stored hashed. Empty when the screen is off.
    queueDisplayHash: { type: String, default: '', index: true },
    // Held for a moment while the cash drawer is being closed (see closeShift).
    drawerLockUntil: { type: Date, default: null, select: false },
    // Held while an online booking finds or opens the visitor's file and books on it.
    onlineBookingLockUntil: { type: Date, default: null, select: false },
    // Extra tools switched on for the clinic's specialty (dental chart, photos, growth).
    specialtyTools: { type: [{ type: String, enum: SPECIALTY_TOOLS }], default: [] },
    // Notes only the platform team sees (discounts agreed, contact person...).
    adminNotes: { type: String, default: '', maxlength: 4000, select: false },
    // The price agreed with this clinic when it differs from the list fee (platform only).
    subscriptionDiscount: {
      type: new mongoose.Schema({
        mode: { type: String, enum: DISCOUNT_MODES, default: 'none' },
        percent: { type: Number, min: 0, max: 100, default: 0 },
        firstPrice: { type: Number, min: 0, default: 0 },
      }, { _id: false }),
      default: () => ({}),
      select: false,
    },
    // The subscription ledger the platform keeps. A renewal adds a billing cycle with what it
    // costs (amountDue) and what was paid then (amount); a collection is money received later.
    // Whether the clinic got its starting drug list (mental-health clinics: the psychiatry list).
    drugListSeeded: { type: Boolean, default: false, select: false },
    // A fixed amount some members (usually the front desk) take from every charged session.
    // Finance only, read through /finance/staff-cuts.
    staffCuts: {
      type: [new mongoose.Schema({
        userId: { type: mongoose.Schema.Types.ObjectId, ref: 'User', required: true },
        amount: { type: Number, required: true, min: 0 },
        // Their cut from an online session instead (often one desk handles those alone).
        onlineAmount: { type: Number, default: 0, min: 0 },
        // Their cut from each of the owner's own sessions (none until set; never a clinician's).
        ownerAmount: { type: Number, default: null, min: 0 },
      }, { _id: false })],
      default: [],
      select: false,
    },
    subscriptionPayments: {
      type: [new mongoose.Schema({
        kind: { type: String, enum: ['renewal', 'collection'], default: 'renewal' },
        // Older renewals have no amountDue: they were paid in full, so it equals amount.
        amountDue: { type: Number, min: 0, default: null },
        amount: { type: Number, required: true, min: 0 },
        method: { type: String, enum: ['', ...SUBSCRIPTION_PAYMENT_METHODS], default: '' },
        paidAt: { type: Date, required: true },
        periodEndsAt: { type: Date, default: null },
        // The end date before this renewal, so deleting it can put the subscription back.
        previousEndsAt: { type: Date },
        note: { type: String, default: '', trim: true },
        recordedBy: { type: String, default: '' },
      }, { timestamps: { createdAt: true, updatedAt: false } })],
      default: [],
      select: false,
    },
    // The last patient file number handed out. Unset until the first one is needed.
    patientCounter: { type: Number },
  },
  { timestamps: true },
)

clinicSchema.index({ status: 1 })
clinicSchema.index({ subscriptionStatus: 1 })

clinicSchema.methods.toSafeObject = function toSafeObject() {
  return {
    id: this._id.toString(),
    name: this.name,
    nameAr: this.nameAr ?? '',
    slug: this.slug,
    type: this.type,
    structure: this.structure || 'clinic',
    description: this.description,
    logo: this.logo,
    phone: this.phone,
    email: this.email,
    website: this.website,
    address: this.address,
    area: this.area,
    buildingNumber: this.buildingNumber,
    mapsUrl: this.mapsUrl,
    city: this.city,
    country: this.country,
    timezone: this.timezone,
    status: this.status,
    plan: this.plan,
    annualFee: this.annualFee,
    subscriptionStatus: this.subscriptionStatus,
    subscriptionStartsAt: this.subscriptionStartsAt,
    subscriptionEndsAt: this.subscriptionEndsAt,
    workingHours: this.workingHours,
    queueDisplay: Boolean(this.queueDisplayHash),
    specialtyTools: this.specialtyTools ?? [],
    reminders: {
      enabled: this.reminders?.enabled !== false,
      hoursBefore: this.reminders?.hoursBefore ?? 24,
      cancellationEmail: this.reminders?.cancellationEmail !== false,
    },
    createdAt: this.createdAt,
    updatedAt: this.updatedAt,
  }
}

clinicSchema.methods.toPublicObject = function toPublicObject() {
  return {
    id: this._id.toString(),
    name: this.name,
    slug: this.slug,
    type: this.type,
    description: this.description,
    logo: this.logo,
    phone: this.phone,
    email: this.email,
    website: this.website,
    address: this.address,
    area: this.area,
    city: this.city,
    country: this.country,
    timezone: this.timezone,
    status: this.status,
    workingHours: this.workingHours,
  }
}

export const Clinic = mongoose.model('Clinic', clinicSchema)
