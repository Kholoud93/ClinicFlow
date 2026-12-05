import { Router } from 'express'
import { authenticate } from '../../middleware/authenticate.js'
import { requireAreaAccess, requireClinicContext } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as drawerController from './cash-drawer.controller.js'
import { closeShiftSchema } from './cash-drawer.validation.js'

export const cashDrawerRouter = Router()

// Whoever takes payments can see the open shift and close it.
cashDrawerRouter.use(authenticate, requireClinicContext, requireAreaAccess('billing'))

cashDrawerRouter.get('/current', asyncHandler(drawerController.current))
cashDrawerRouter.post('/close', validate(closeShiftSchema), asyncHandler(drawerController.close))
cashDrawerRouter.get('/closings', asyncHandler(drawerController.closings))
