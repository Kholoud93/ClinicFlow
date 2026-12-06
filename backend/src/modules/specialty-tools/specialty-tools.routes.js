import express, { Router } from 'express'
import { MEDICAL_RECORD_ROLES } from '../../constants/roles.js'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext, requireClinicRoles } from '../../middleware/clinic-context.js'
import { validate } from '../../middleware/validate.js'
import { ApiError } from '../../utils/api-error.js'
import { asyncHandler } from '../../utils/async-handler.js'
import { PHOTO_MAX_BYTES, PHOTO_TYPES } from './specialty-tools.constants.js'
import * as controller from './specialty-tools.controller.js'
import {
  addGrowthSchema,
  addPhotoSchema,
  growthIdSchema,
  patientQuerySchema,
  photoIdSchema,
  setToothSchema,
} from './specialty-tools.validation.js'

/** Only clinics that switched the tool on in settings can use it. */
function requireTool(tool) {
  return (req, _res, next) => {
    if (!req.clinic?.specialtyTools?.includes(tool)) {
      next(new ApiError(403, 'This tool is turned off for the clinic'))
      return
    }
    next()
  }
}

// Clinical data: the same people who read medical records, limited to their care team.
export const specialtyToolsRouter = Router()

specialtyToolsRouter.use(authenticate, requireClinicContext, requireClinicRoles(...MEDICAL_RECORD_ROLES))

const dental = requireTool('dental')
specialtyToolsRouter.get('/dental', dental, validate(patientQuerySchema), asyncHandler(controller.dentalChart))
specialtyToolsRouter.put('/dental/:patientId/teeth/:tooth', dental, validate(setToothSchema), asyncHandler(controller.setTooth))

const photos = requireTool('photos')
specialtyToolsRouter.get('/photos', photos, validate(patientQuerySchema), asyncHandler(controller.listPhotos))
specialtyToolsRouter.post(
  '/photos',
  photos,
  express.raw({ type: PHOTO_TYPES, limit: PHOTO_MAX_BYTES }),
  validate(addPhotoSchema),
  asyncHandler(controller.addPhoto),
)
specialtyToolsRouter.get('/photos/:photoId/image', photos, validate(photoIdSchema), asyncHandler(controller.photoImage))
specialtyToolsRouter.delete('/photos/:photoId', photos, validate(photoIdSchema), asyncHandler(controller.removePhoto))

const growth = requireTool('growth')
specialtyToolsRouter.get('/growth', growth, validate(patientQuerySchema), asyncHandler(controller.listGrowth))
specialtyToolsRouter.post('/growth', growth, validate(addGrowthSchema), asyncHandler(controller.addGrowth))
specialtyToolsRouter.delete('/growth/:entryId', growth, validate(growthIdSchema), asyncHandler(controller.removeGrowth))
