import { Router } from 'express'
import { CLINIC_ROLE, MEDICAL_RECORD_ROLES } from '../../constants/roles.js'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requireClinicFeature, requireClinicRoles } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import { keepDemoClinic } from '../demo/public-demo.js'
import { requirePrescribingRole } from '../prescriptions/prescription.routes.js'
import * as controller from './prescription-pad.controller.js'
import { doctorImageSchema, imageSchema, layoutSchema } from './prescription-pad.validation.js'

// The printed prescription: the clinic's pad and where things go on it (owner and admin),
// and each prescriber's own signature and stamp. Clinicians read them to print.
export const prescriptionPadRouter = Router()

prescriptionPadRouter.use(authenticate, requireClinicContext, requireClinicFeature('prescriptions'))

const readers = requireClinicRoles(...MEDICAL_RECORD_ROLES)
const managers = requireClinicRoles(CLINIC_ROLE.OWNER, CLINIC_ROLE.ADMIN)

prescriptionPadRouter.get('/', readers, asyncHandler(controller.get))
prescriptionPadRouter.get('/background', readers, asyncHandler(controller.background))
prescriptionPadRouter.get('/signatures/:doctorId', readers, validate(doctorImageSchema), asyncHandler(controller.signature))

prescriptionPadRouter.put('/background', managers, keepDemoClinic, validate(imageSchema), asyncHandler(controller.setBackground))
prescriptionPadRouter.delete('/background', managers, keepDemoClinic, asyncHandler(controller.removeBackground))
prescriptionPadRouter.put('/layout', managers, keepDemoClinic, validate(layoutSchema), asyncHandler(controller.setLayout))

prescriptionPadRouter.put('/signature', requirePrescribingRole, keepDemoClinic, validate(imageSchema), asyncHandler(controller.setSignature))
prescriptionPadRouter.delete('/signature', requirePrescribingRole, keepDemoClinic, asyncHandler(controller.removeSignature))
