import { Router } from 'express'
import { appointmentRouter } from '../modules/appointments/appointment.routes.js'
import { auditLogRouter } from '../modules/audit-logs/audit-log.routes.js'
import { authRouter, publicPhotoRouter } from '../modules/auth/auth.routes.js'
import { cashDrawerRouter } from '../modules/cash-drawer/cash-drawer.routes.js'
import { contractRouter } from '../modules/contracts/contract.routes.js'
import { clinicRouter } from '../modules/clinics/clinic.routes.js'
import { doctorRouter } from '../modules/doctors/doctor.routes.js'
import { financeRouter } from '../modules/finance/finance.routes.js'
import { healthRouter } from '../modules/health/health.routes.js'
import { invoiceRouter } from '../modules/invoices/invoice.routes.js'
import { measureRouter, publicMeasureRouter } from '../modules/measures/measure.routes.js'
import { specialtyToolsRouter, toolsDueRouter } from '../modules/specialty-tools/specialty-tools.routes.js'
import { patientFileRouter } from '../modules/patient-files/patient-file.routes.js'
import { examinationRouter } from '../modules/examinations/examination.routes.js'
import { screeningRouter } from '../modules/screenings/screening.routes.js'
import { medicalRecordRouter } from '../modules/medical-records/medical-record.routes.js'
import { patientRouter } from '../modules/patients/patient.routes.js'
import { pushRouter } from '../modules/push/push.routes.js'
import { notificationRouter } from '../modules/notifications/notification.routes.js'
import { packageRouter } from '../modules/packages/package.routes.js'
import { paymentRouter } from '../modules/payments/payment.routes.js'
import { portalRouter, queueDisplayRouter } from '../modules/portal/portal.routes.js'
import { reportRouter } from '../modules/reports/report.routes.js'
import { drugRouter } from '../modules/drugs/drug.routes.js'
import { prescriptionRouter } from '../modules/prescriptions/prescription.routes.js'
import { prescriptionPadRouter } from '../modules/prescription-pad/prescription-pad.routes.js'
import { treatmentPlanRouter } from '../modules/treatment-plans/treatment-plan.routes.js'
import { platformRouter, publicLogoRouter } from '../modules/platform/platform.routes.js'
import { publicBookingRouter } from '../modules/public-booking/public-booking.routes.js'
import { serviceRouter } from '../modules/services/service.routes.js'
import { specialtyRouter } from '../modules/specialties/specialty.routes.js'
import { staffRouter } from '../modules/staff/staff.routes.js'
import { demoRouter } from '../modules/demo/demo.routes.js'
import { jobApplicationRouter, publicApplicationRouter } from '../modules/job-applications/job-application.routes.js'

export const apiRouter = Router()

apiRouter.use(healthRouter)
apiRouter.use('/auth', authRouter)
apiRouter.use('/demo', demoRouter)
apiRouter.use('/clinics/current/queue-display', queueDisplayRouter)
apiRouter.use('/clinics', clinicRouter)
apiRouter.use('/patients', patientRouter)
apiRouter.use('/doctors', doctorRouter)
apiRouter.use('/specialties', specialtyRouter)
apiRouter.use('/services', serviceRouter)
apiRouter.use('/staff', staffRouter)
apiRouter.use('/appointments', appointmentRouter)
apiRouter.use('/medical-records', medicalRecordRouter)
apiRouter.use('/prescriptions', prescriptionRouter)
apiRouter.use('/drugs', drugRouter)
apiRouter.use('/prescription-pad', prescriptionPadRouter)
apiRouter.use('/treatment-plans', treatmentPlanRouter)
apiRouter.use('/packages', packageRouter)
apiRouter.use('/invoices', invoiceRouter)
apiRouter.use('/payments', paymentRouter)
apiRouter.use('/finance', financeRouter)
apiRouter.use('/cash-drawer', cashDrawerRouter)
apiRouter.use('/measures', measureRouter)
apiRouter.use('/specialty-tools/due', toolsDueRouter)
apiRouter.use('/specialty-tools', specialtyToolsRouter)
apiRouter.use('/patient-files', patientFileRouter)
apiRouter.use('/examinations', examinationRouter)
apiRouter.use('/screenings', screeningRouter)
apiRouter.use('/contracts', contractRouter)
apiRouter.use('/job-applications', jobApplicationRouter)
apiRouter.use('/reports', reportRouter)
apiRouter.use('/audit-logs', auditLogRouter)
apiRouter.use('/notifications', notificationRouter)
apiRouter.use('/push', pushRouter)
apiRouter.use('/platform', platformRouter)
apiRouter.use('/public/logos', publicLogoRouter)
apiRouter.use('/public/photos', publicPhotoRouter)
apiRouter.use('/public/measures', publicMeasureRouter)
apiRouter.use('/public', publicApplicationRouter)
apiRouter.use('/public', portalRouter)
apiRouter.use('/public', publicBookingRouter)
