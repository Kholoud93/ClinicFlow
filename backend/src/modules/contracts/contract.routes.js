import { Router } from 'express'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requirePermission } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as contractController from './contract.controller.js'
import {
  claimIdSchema,
  contractIdSchema,
  coverageSchema,
  createContractSchema,
  listClaimsSchema,
  payClaimsSchema,
  rejectClaimSchema,
  submitClaimsSchema,
  updateContractSchema,
} from './contract.validation.js'

export const contractRouter = Router()

// Insurance and company contracts. Anyone in the clinic can see them (to book
// and bill); changing them is a catalog matter, and claims are finance.
contractRouter.use(authenticate, requireClinicContext)

contractRouter.get('/', asyncHandler(contractController.list))
contractRouter.post('/', requirePermission('catalog.edit'), validate(createContractSchema), asyncHandler(contractController.create))

contractRouter.get('/claims', requirePermission('finance.view'), validate(listClaimsSchema), asyncHandler(contractController.claims))
contractRouter.post('/claims/submit', requirePermission('finance.view'), validate(submitClaimsSchema), asyncHandler(contractController.submitClaims))
contractRouter.post('/claims/pay', requirePermission('finance.view'), validate(payClaimsSchema), asyncHandler(contractController.payClaims))
contractRouter.post('/claims/:invoiceId/reject', requirePermission('finance.view'), validate(rejectClaimSchema), asyncHandler(contractController.rejectClaim))
contractRouter.post('/claims/:invoiceId/reopen', requirePermission('finance.view'), validate(claimIdSchema), asyncHandler(contractController.reopenClaim))

contractRouter.get('/:contractId/coverage', validate(coverageSchema), asyncHandler(contractController.coverage))
contractRouter.patch('/:contractId', requirePermission('catalog.edit'), validate(updateContractSchema), asyncHandler(contractController.update))
contractRouter.delete('/:contractId', requirePermission('catalog.edit'), validate(contractIdSchema), asyncHandler(contractController.remove))
