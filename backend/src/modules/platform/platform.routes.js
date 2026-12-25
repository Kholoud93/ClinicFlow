import { Router } from 'express'
import { authenticate } from '../../middleware/authenticate.js'
import { requirePlatformAdmin } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import { clinicIdParamSchema, platformStatusSchema } from '../clinics/clinic.validation.js'
import { deletePublicDemo, publicDemoAccounts, rebuildPublicDemo, reserveDemoNames } from '../demo/public-demo.js'
import { sendSuccess } from '../../utils/response.js'
import * as platformController from './platform.controller.js'
import {
  clinicLogoParamsSchema,
  clinicLogoSchema,
  clinicNotesSchema,
  ownerPasswordSchema,
  ownerEmailSchema,
  platformLogsSchema,
  renewClinicSchema,
  collectPaymentSchema,
  updatePaymentSchema,
  paymentIdSchema,
  createPlatformClinicSchema,
  listPlatformClinicsSchema,
  updatePlatformClinicSchema,
} from './platform.validation.js'

export const platformRouter = Router()

// Clinic logos are public: the booking page, the waiting-room screen and the visit page show them.
export const publicLogoRouter = Router()
publicLogoRouter.get('/:clinicId', validate(clinicLogoParamsSchema), asyncHandler(platformController.publicLogo))

platformRouter.use(authenticate, requirePlatformAdmin)

platformRouter.get('/stats', asyncHandler(platformController.stats))
platformRouter.get(
  '/clinics',
  validate(listPlatformClinicsSchema),
  asyncHandler(platformController.listClinics),
)
platformRouter.post(
  '/clinics',
  reserveDemoNames,
  validate(createPlatformClinicSchema),
  asyncHandler(platformController.createClinic),
)
platformRouter.get(
  '/clinics/:clinicId',
  validate(clinicIdParamSchema),
  asyncHandler(platformController.getClinic),
)
platformRouter.patch(
  '/clinics/:clinicId',
  reserveDemoNames,
  validate(updatePlatformClinicSchema),
  asyncHandler(platformController.updateClinic),
)
platformRouter.patch(
  '/clinics/:clinicId/status',
  validate(platformStatusSchema),
  asyncHandler(platformController.updateStatus),
)
platformRouter.delete(
  '/clinics/:clinicId',
  validate(clinicIdParamSchema),
  asyncHandler(platformController.removeClinic),
)

platformRouter.post('/clinics/:clinicId/renew', validate(renewClinicSchema), asyncHandler(platformController.renew))
platformRouter.put('/clinics/:clinicId/notes', validate(clinicNotesSchema), asyncHandler(platformController.saveNotes))
platformRouter.post('/clinics/:clinicId/owner-password', validate(ownerPasswordSchema), asyncHandler(platformController.ownerPassword))
platformRouter.post('/clinics/:clinicId/owner-email', validate(ownerEmailSchema), asyncHandler(platformController.ownerEmail))
platformRouter.put('/clinics/:clinicId/logo', validate(clinicLogoSchema), asyncHandler(platformController.saveLogo))
platformRouter.delete('/clinics/:clinicId/logo', validate(clinicLogoParamsSchema), asyncHandler(platformController.removeLogo))
platformRouter.post('/clinics/:clinicId/collections', validate(collectPaymentSchema), asyncHandler(platformController.collect))
platformRouter.patch('/clinics/:clinicId/payments/:paymentId', validate(updatePaymentSchema), asyncHandler(platformController.updatePayment))
platformRouter.delete('/clinics/:clinicId/payments/:paymentId', validate(paymentIdSchema), asyncHandler(platformController.removePayment))
platformRouter.get('/collections', asyncHandler(platformController.collections))
platformRouter.get('/logs', validate(platformLogsSchema), asyncHandler(platformController.logs))

// The public demo clinic on the login page: build or rebuild it (dated from today), or remove it.
platformRouter.get('/demo', asyncHandler(async (_req, res) => {
  sendSuccess(res, { message: 'Demo status', data: await publicDemoAccounts() })
}))
platformRouter.post('/demo', asyncHandler(async (_req, res) => {
  sendSuccess(res, { message: 'Demo ready', data: await rebuildPublicDemo() })
}))
platformRouter.delete('/demo', asyncHandler(async (_req, res) => {
  sendSuccess(res, { message: 'Demo removed', data: await deletePublicDemo() })
}))
