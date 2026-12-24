import { ZipWriter } from '../../utils/zip-writer.js'
import { Appointment } from '../appointments/appointment.model.js'
import { AuditLog } from '../audit-logs/audit-log.model.js'
import { CashClosing } from '../cash-drawer/cash-closing.model.js'
import { Doctor } from '../doctors/doctor.model.js'
import { Expense } from '../finance/expense.model.js'
import { Invoice } from '../invoices/invoice.model.js'
import { MeasureRequest, MeasureResponse } from '../measures/measure.model.js'
import { MedicalRecord } from '../medical-records/medical-record.model.js'
import { Examination } from '../examinations/examination.model.js'
import { Membership } from '../memberships/membership.model.js'
import { PatientPackage, SessionPackage } from '../packages/package.model.js'
import { Contract } from '../contracts/contract.model.js'
import { PatientFile } from '../patient-files/patient-file.model.js'
import { Patient } from '../patients/patient.model.js'
import { CreditEntry } from '../payments/credit.model.js'
import { Payment } from '../payments/payment.model.js'
import { Prescription } from '../prescriptions/prescription.model.js'
import { Service } from '../services/service.model.js'
import { Specialty } from '../specialties/specialty.model.js'
import { ClinicalPhoto, DentalTooth, GrowthMeasurement, ToolEntry } from '../specialty-tools/specialty-tools.model.js'
import { TreatmentPlan } from '../treatment-plans/treatment-plan.model.js'

/*
 * Everything a clinic owns, in one ZIP, for the owner to keep or take elsewhere:
 *   - one Excel-ready CSV per kind of record, with Arabic headings and names
 *     instead of ids;
 *   - every clinical photo as an image file;
 *   - the same data as JSON (data/), complete, for moving to another system.
 * Login secrets (password hashes, 2FA, links' token hashes) are never included.
 */

const AR = {
  appointment: { pending: 'محجوز', confirmed: 'مؤكد', arrived: 'وصل', 'in-session': 'جوه الكشف', completed: 'خلص', cancelled: 'ملغي', 'no-show': 'ما جاش' },
  invoice: { draft: 'مسودة', open: 'مستحقة', partial: 'مدفوعة جزئيًا', paid: 'مدفوعة', void: 'ملغية' },
  method: { cash: 'كاش', card: 'كارت', transfer: 'تحويل', instapay: 'إنستاباي', wallet: 'محفظة', balance: 'من الرصيد' },
  gender: { male: 'ذكر', female: 'أنثى' },
  role: { owner: 'صاحب العيادة', admin: 'مدير', doctor: 'طبيب', psychiatrist: 'طبيب نفسي', therapist: 'معالج نفسي', receptionist: 'استقبال', accountant: 'محاسب' },
  plan: { active: 'شغالة', paused: 'متوقفة', completed: 'خلصت' },
  prescription: { active: 'سارية', cancelled: 'ملغية' },
  credit: { deposit: 'إيداع', withdraw: 'سحب' },
  stage: { before: 'قبل', after: 'بعد', progress: 'أثناء العلاج' },
  file: { lab: 'تحاليل', radiology: 'أشعة', report: 'تقرير', referral: 'تحويل', other: 'أخرى' },
}
const tr = (map, value) => (value ? map[value] ?? value : '')

// A cell starting with = + - @ (or a tab/CR) runs as a formula in Excel; a leading ' keeps it text.
// Plain numbers and phone numbers (+2010…, -50) are left as they are.
const FORMULA_START = /^[=+\-@\t\r]/
const PLAIN_NUMBER = /^[+-]?[\d\s().-]+$/

function csvCell(value) {
  let text = value === null || value === undefined ? '' : String(value)
  if (FORMULA_START.test(text) && !PLAIN_NUMBER.test(text)) text = `'${text}`
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text
}
/** UTF-8 with BOM, so Excel shows Arabic correctly. */
function toCsv(headers, rows) {
  return `﻿${[headers, ...rows].map((row) => row.map(csvCell).join(',')).join('\r\n')}\r\n`
}

/** A file or folder name that is safe on Windows, macOS and Linux. */
function safeName(value) {
  return String(value || '').replace(/[\\/:*?"<>|\u0000-\u001f]/g, ' ').replace(/\s+/g, ' ').trim().slice(0, 60) || 'بدون-اسم'
}

const personName = (person) => (person ? `${person.firstName ?? ''} ${person.lastName ?? ''}`.trim() : '')

const TOOL_NAMES = {
  vitals: 'متابعة المؤشرات',
  pregnancy: 'متابعة الحمل',
  surgery: 'العمليات',
  body: 'خريطة الجسم والجبس',
  eye: 'فحص النظر',
  laser: 'إعدادات جلسات الليزر',
  physio: 'العلاج الطبيعي',
  nutrition: 'التغذية',
}

/** A tool record's own fields as "key: value" pairs, skipping the empty ones. */
function entryDetails(data = {}) {
  const parts = []
  const walk = (value, prefix) => {
    for (const [key, item] of Object.entries(value ?? {})) {
      const name = prefix ? `${prefix}.${key}` : key
      if (item && typeof item === 'object' && !Array.isArray(item)) walk(item, name)
      else if (item !== null && item !== '' && item !== false && !(Array.isArray(item) && !item.length)) parts.push(`${name}: ${Array.isArray(item) ? item.join(', ') : item}`)
    }
  }
  walk(data, '')
  return parts.join(' | ')
}

export async function exportClinic(clinic, out) {
  const clinicId = clinic._id
  const own = { clinicId }
  const timezone = clinic.timezone || 'Africa/Cairo'
  const stampFormat = new Intl.DateTimeFormat('en-CA', { timeZone: timezone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
  const at = (date) => (date ? stampFormat.format(new Date(date)).replace(',', '') : '')

  const [patients, doctors, services, specialties, memberships] = await Promise.all([
    Patient.find(own).sort({ fileNumber: 1, createdAt: 1 }).lean(),
    Doctor.find(own).lean(),
    Service.find(own).lean(),
    Specialty.find(own).lean(),
    Membership.find(own).populate('userId', 'fullName email phone').lean(),
  ])
  const patientById = new Map(patients.map((p) => [p._id.toString(), p]))
  const doctorById = new Map(doctors.map((d) => [d._id.toString(), d]))
  const serviceById = new Map(services.map((s) => [s._id.toString(), s]))
  const specialtyById = new Map(specialties.map((s) => [s._id.toString(), s]))
  const patientName = (id) => personName(patientById.get(id?.toString()))
  const fileNumber = (id) => patientById.get(id?.toString())?.fileNumber ?? ''
  const doctorName = (id) => personName(doctorById.get(id?.toString()))

  const [appointments, records, prescriptions, plans, invoices, payments, credits, expenses, closings, teeth, growth, measures, packages, enrollments, auditLogs, measureRequests, contracts, toolEntries, examinations] = await Promise.all([
    Appointment.find(own).sort({ startAt: 1 }).lean(),
    MedicalRecord.find(own).sort({ date: 1, createdAt: 1 }).lean(),
    Prescription.find(own).sort({ date: 1, createdAt: 1 }).lean(),
    TreatmentPlan.find(own).sort({ startDate: 1, createdAt: 1 }).lean(),
    Invoice.find(own).sort({ issuedOn: 1, createdAt: 1 }).lean(),
    Payment.find(own).sort({ createdAt: 1 }).lean(),
    CreditEntry.find(own).sort({ createdAt: 1 }).lean(),
    Expense.find(own).sort({ paidOn: 1, createdAt: 1 }).lean(),
    CashClosing.find(own).sort({ to: 1 }).lean(),
    DentalTooth.find(own).sort({ patientId: 1, tooth: 1 }).lean(),
    GrowthMeasurement.find(own).sort({ patientId: 1, takenOn: 1 }).lean(),
    MeasureResponse.find(own).sort({ takenOn: 1 }).lean(),
    SessionPackage.find(own).lean(),
    PatientPackage.find(own).sort({ purchasedOn: 1 }).lean(),
    AuditLog.find(own).sort({ createdAt: 1 }).lean(),
    MeasureRequest.find(own).select('-tokenHash').lean(),
    Contract.find(own).sort({ name: 1 }).lean(),
    ToolEntry.find(own).sort({ patientId: 1, tool: 1, takenOn: 1 }).lean(),
    Examination.find(own).sort({ date: 1, createdAt: 1 }).lean(),
  ])
  const invoiceById = new Map(invoices.map((i) => [i._id.toString(), i]))
  const packageById = new Map(packages.map((p) => [p._id.toString(), p]))
  const invoiceTotal = (invoice) => {
    const subtotal = (invoice.items ?? []).reduce((sum, item) => sum + item.quantity * item.unitPrice, 0)
    return { subtotal, discount: Math.min(invoice.discount ?? 0, subtotal), total: subtotal - Math.min(invoice.discount ?? 0, subtotal) }
  }
  const paidOn = new Map()
  for (const payment of payments) {
    const key = payment.invoiceId?.toString()
    const sign = payment.kind === 'refund' ? -1 : 1
    paidOn.set(key, (paidOn.get(key) ?? 0) + sign * payment.amount)
  }

  const sheets = [
    ['المرضى', ['رقم الملف', 'الاسم الأول', 'اسم العائلة', 'الموبايل', 'موبايل تاني', 'الإيميل', 'النوع', 'تاريخ الميلاد', 'الرقم القومي', 'الجنسية', 'الحالة الاجتماعية', 'الوظيفة', 'العنوان', 'شركة التأمين', 'رقم التأمين', 'الطبيب المتابع', 'جهة الطوارئ', 'تليفون الطوارئ', 'ملاحظات', 'الحالة', 'تاريخ التسجيل'],
      patients.map((p) => [p.fileNumber, p.firstName, p.lastName, p.phone, p.secondPhone, p.email, tr(AR.gender, p.gender), p.dateOfBirth, p.nationalId, p.nationality, p.maritalStatus, p.occupation, p.address, p.insuranceCompany, p.insuranceNumber, doctorName(p.primaryDoctorId), p.emergencyContact?.name, p.emergencyContact?.phone, p.notes, p.status === 'inactive' ? 'غير نشط' : 'نشط', at(p.createdAt)])],
    ['المواعيد', ['التاريخ', 'من', 'لحد', 'رقم الملف', 'المريض', 'الطبيب', 'الخدمة', 'الحالة', 'الحجز من', 'أونلاين/في العيادة', 'وصل', 'بدأ', 'خلص', 'متابعة يوم', 'ملاحظات'],
      appointments.map((a) => [a.date, a.startTime, a.endTime, fileNumber(a.patientId), patientName(a.patientId), doctorName(a.doctorId), serviceById.get(a.serviceId?.toString())?.name ?? '', tr(AR.appointment, a.status), a.source === 'online' ? 'حجز أونلاين' : 'الاستقبال', a.mode === 'online' ? 'أونلاين' : 'في العيادة', at(a.arrivedAt), at(a.startedAt), at(a.finishedAt), a.followUpOn ?? '', a.notes])],
    ['السجلات-الطبية', ['التاريخ', 'رقم الملف', 'المريض', 'الطبيب', 'النوع', 'الشكوى', 'التشخيص', 'كود التشخيص', 'العلاج', 'ملاحظات', 'ملاحظات خاصة بالمعالج', 'الضغط', 'النبض', 'الحرارة', 'الحالة', 'اتكتب'],
      records.map((r) => [r.date, fileNumber(r.patientId), patientName(r.patientId), doctorName(r.doctorId), r.type, r.reason, r.diagnosis, r.diagnosisCode, r.treatment, r.notes, r.privateNotes, r.bloodPressure, r.heartRate, r.temperature, r.status === 'signed' ? 'موقّع' : 'مسودة', at(r.createdAt)])],
    ['الفحوصات', ['التاريخ', 'رقم الملف', 'المريض', 'الطبيب', 'الفحص'],
      examinations.map((e) => [e.date, fileNumber(e.patientId), patientName(e.patientId), e.authorName || doctorName(e.doctorId),
        (e.sections ?? []).map((s) => [s.title, s.text, ...(s.fields ?? []).map((f) => `${f.label}: ${f.value}`)].filter(Boolean).join('\n')).join('\n\n')])],
    ['الروشتات', ['التاريخ', 'الرقم', 'رقم الملف', 'المريض', 'الطبيب', 'الأدوية', 'ملاحظات', 'الحالة'],
      prescriptions.map((p) => [p.date, p.reference, fileNumber(p.patientId), patientName(p.patientId), doctorName(p.doctorId),
        (p.items ?? []).map((i) => [i.drugName, i.strength, i.form, i.dose, i.frequency, i.duration, i.instructions].filter(Boolean).join(' - ')).join(' | '), p.notes, tr(AR.prescription, p.status)])],
    ['خطط-العلاج', ['البداية', 'المراجعة', 'رقم الملف', 'المريض', 'الطبيب', 'التركيز', 'الأهداف', 'التدخلات', 'التكرار', 'الحالة', 'ملاحظات'],
      plans.map((p) => [p.startDate, p.reviewDate, fileNumber(p.patientId), patientName(p.patientId), doctorName(p.doctorId), p.focus, Array.isArray(p.goals) ? p.goals.map((g) => (typeof g === 'string' ? g : g.text ?? JSON.stringify(g))).join(' | ') : p.goals, Array.isArray(p.interventions) ? p.interventions.join(' | ') : p.interventions, p.frequency, tr(AR.plan, p.status), p.notes])],
    ['الفواتير', ['رقم الفاتورة', 'التاريخ', 'رقم الملف', 'المريض', 'البنود', 'الإجمالي قبل الخصم', 'الخصم', 'الإجمالي', 'المدفوع', 'الباقي', 'الحالة', 'سبب الإلغاء'],
      invoices.map((i) => {
        const { subtotal, discount, total } = invoiceTotal(i)
        const paid = Math.round((paidOn.get(i._id.toString()) ?? 0) * 100) / 100
        return [i.number, i.issuedOn, fileNumber(i.patientId), patientName(i.patientId), (i.items ?? []).map((item) => `${item.description} × ${item.quantity} = ${item.quantity * item.unitPrice}`).join(' | '), subtotal, discount, total, paid, i.status === 'void' ? 0 : Math.max(0, Math.round((total - paid) * 100) / 100), tr(AR.invoice, i.status), i.voidReason]
      })],
    ['المدفوعات', ['التاريخ', 'رقم الفاتورة', 'رقم الملف', 'المريض', 'المبلغ', 'النوع', 'طريقة الدفع', 'ملاحظات'],
      payments.map((p) => { const inv = invoiceById.get(p.invoiceId?.toString()); return [p.paidOn ?? at(p.createdAt), inv?.number ?? '', fileNumber(inv?.patientId), patientName(inv?.patientId), p.amount, p.kind === 'refund' ? 'مرتجع' : 'دفع', tr(AR.method, p.method), p.notes] })],
    ['رصيد-المرضى', ['التاريخ', 'رقم الملف', 'المريض', 'النوع', 'المبلغ', 'طريقة الدفع', 'ملاحظات'],
      credits.map((c) => [c.date ?? at(c.createdAt), fileNumber(c.patientId), patientName(c.patientId), tr(AR.credit, c.kind), c.amount, tr(AR.method, c.method), c.notes])],
    ['المصروفات', ['التاريخ', 'البند', 'الوصف', 'المبلغ', 'طريقة الدفع', 'ملاحظات'],
      expenses.map((e) => [e.paidOn, e.category, e.description, e.amount, tr(AR.method, e.method), e.notes])],
    ['تقفيل-الخزنة', ['من', 'لحد', 'المفروض في الدرج', 'اللي اتعد', 'الفرق', 'قفله', 'ملاحظات'],
      closings.map((c) => [at(c.from), at(c.to), c.expectedCash, c.countedCash, c.difference, c.closedByName, c.notes])],
    ['خريطة-الأسنان', ['رقم الملف', 'المريض', 'السنة', 'الحالة', 'ملاحظة', 'عدّلها', 'آخر تعديل'],
      teeth.map((t) => [fileNumber(t.patientId), patientName(t.patientId), t.tooth, t.status, t.note, t.updatedByName, at(t.updatedAt)])],
    ['قياسات-النمو', ['التاريخ', 'رقم الملف', 'المريض', 'الوزن (كجم)', 'الطول (سم)', 'محيط الراس (سم)', 'ملاحظات', 'سجّلها'],
      growth.map((g) => [g.takenOn, fileNumber(g.patientId), patientName(g.patientId), g.weightKg, g.heightCm, g.headCm, g.notes, g.recordedByName])],
    ['أدوات-التخصص', ['التاريخ', 'رقم الملف', 'المريض', 'الأداة', 'النوع', 'التفاصيل', 'سجّلها'],
      toolEntries.map((e) => [e.takenOn, fileNumber(e.patientId), patientName(e.patientId), TOOL_NAMES[e.tool] ?? e.tool, e.kind, entryDetails(e.data), e.recordedByName])],
    ['المقاييس-النفسية', ['التاريخ', 'رقم الملف', 'المريض', 'المقياس', 'الدرجة', 'المستوى', 'ملاحظات', 'سجّلها'],
      measures.map((m) => [m.takenOn, fileNumber(m.patientId), patientName(m.patientId), m.measure, m.score, m.severity, m.notes, m.recordedByName])],
    ['باقات-الجلسات', ['تاريخ الشراء', 'ينتهي', 'رقم الملف', 'المريض', 'الباقة', 'النوع', 'العدد', 'المستخدم', 'الفاضل', 'الحالة'],
      enrollments.map((e) => {
        const pulses = e.unit === 'pulses'
        const total = pulses ? e.pulsesTotal : e.sessionsTotal
        const used = pulses ? e.pulsesUsed : e.sessionsUsed
        return [e.purchasedOn, e.expiresOn, fileNumber(e.patientId), patientName(e.patientId), packageById.get(e.packageId?.toString())?.name ?? '', pulses ? 'نبضات' : 'جلسات', total, used, Math.max(0, total - used), e.status]
      })],
    ['الأطباء', ['الاسم', 'التخصص', 'الموبايل', 'الإيميل', 'سنين الخبرة', 'الحالة'],
      doctors.map((d) => [personName(d), specialtyById.get(d.specialtyId?.toString())?.name ?? '', d.phone, d.email, d.yearsExperience, d.status])],
    ['الخدمات', ['الخدمة', 'التخصص', 'المدة (دقيقة)', 'السعر', 'سعر النبضة', 'شغالة'],
      services.map((s) => [s.name, specialtyById.get(s.specialtyId?.toString())?.name ?? '', s.durationMinutes, s.price, s.pricePerPulse ?? 0, s.active === false ? 'لأ' : 'أيوه'])],
    ['الموظفين', ['الاسم', 'الإيميل', 'الموبايل', 'الدور', 'الحالة'],
      memberships.map((m) => [m.userId?.fullName, m.userId?.email, m.userId?.phone, tr(AR.role, m.role), m.status])],
    ['سجل-المراجعة', ['الوقت', 'المستخدم', 'الدور', 'العملية', 'رقم الملف', 'المريض'],
      auditLogs.map((l) => [at(l.createdAt), l.userName, tr(AR.role, l.role), l.action, fileNumber(l.patientId), patientName(l.patientId)])],
  ]

  const zip = new ZipWriter(out)
  const photoCount = await ClinicalPhoto.countDocuments(own)
  const fileCount = await PatientFile.countDocuments(own)
  await zip.add('اقرأني.txt', readme(clinic, at(new Date()), sheets, photoCount, fileCount))
  for (const [name, headers, rows] of sheets) {
    await zip.add(`${name}.csv`, toCsv(headers, rows))
  }

  // Photos, one at a time so a big gallery never sits in memory.
  const cursor = ClinicalPhoto.find(own).select('+data').sort({ patientId: 1, takenOn: 1 }).cursor()
  for await (const photo of cursor) {
    const patient = patientById.get(photo.patientId.toString())
    const folder = safeName(`${patient?.fileNumber ?? ''} ${personName(patient)}`)
    const ext = photo.contentType === 'image/png' ? 'png' : photo.contentType === 'image/webp' ? 'webp' : 'jpg'
    const label = safeName([photo.takenOn, tr(AR.stage, photo.stage), photo.area].filter(Boolean).join(' '))
    await zip.add(`الصور/${folder}/${label} ${photo._id.toString().slice(-6)}.${ext}`, photo.data, { compress: false })
  }

  // Lab results, scans and reports, the same way.
  const fileList = []
  const files = PatientFile.find(own).select('+data').sort({ patientId: 1, documentDate: 1 }).cursor()
  for await (const file of files) {
    const patient = patientById.get(file.patientId.toString())
    const folder = safeName(`${patient?.fileNumber ?? ''} ${personName(patient)}`)
    const ext = { 'application/pdf': 'pdf', 'image/png': 'png', 'image/webp': 'webp' }[file.contentType] ?? 'jpg'
    const label = safeName([file.documentDate, tr(AR.file, file.category), file.title].filter(Boolean).join(' '))
    const path = `ملفات-المرضى/${folder}/${label} ${file._id.toString().slice(-6)}.${ext}`
    await zip.add(path, file.data, { compress: false })
    const { data: _data, ...details } = file.toObject()
    fileList.push({ ...details, path })
  }

  // Complete data as JSON, for moving to another system.
  const clinicCopy = { ...clinic.toObject() }
  delete clinicCopy.queueDisplayHash
  const raw = {
    clinic: clinicCopy, patients, appointments, medicalRecords: records, prescriptions, treatmentPlans: plans, invoices, payments,
    creditEntries: credits, expenses, cashClosings: closings, dentalChart: teeth, growthMeasurements: growth, measureResponses: measures,
    measureRequests, sessionPackages: packages, patientPackages: enrollments, doctors, services, specialties,
    staff: memberships.map((m) => ({ ...m, userId: m.userId ? { id: m.userId._id, fullName: m.userId.fullName, email: m.userId.email, phone: m.userId.phone } : null })),
    auditLogs, patientFiles: fileList, contracts, toolEntries, examinations,
  }
  for (const [name, value] of Object.entries(raw)) {
    await zip.add(`data/${name}.json`, JSON.stringify(value, null, 2))
  }
  await zip.finish()
  return { files: sheets.length, photos: photoCount, patientFiles: fileCount }
}

function readme(clinic, when, sheets, photos, patientFiles) {
  return [
    `نسخة كاملة من بيانات ${clinic.name}`,
    `اتعملت: ${when}`,
    '',
    'الملفات اللي بامتداد .csv بتتفتح على Excel أو Google Sheets، كل ملف فيه نوع واحد من البيانات:',
    ...sheets.map(([name, , rows]) => `  - ${name}.csv (${rows.length})`),
    '',
    `فولدر "الصور": صور المرضى (${photos})، كل مريض في فولدر باسمه ورقم ملفه.`,
    `فولدر "ملفات-المرضى": التحاليل والأشعة والتقارير (${patientFiles})، بنفس الترتيب.`,
    'فولدر "data": نفس البيانات كاملة بصيغة JSON، لو حبيتوا تنقلوها لسيستم تاني.',
    '',
    'الملف ده فيه بيانات طبية للمرضى. احفظوه في مكان آمن ومتقفل، وماتبعتوهوش على واتساب أو إيميل.',
    '— Eyadix',
  ].join('\r\n')
}
