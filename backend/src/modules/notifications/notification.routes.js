import { Router } from 'express'
import { authenticate } from '../../middleware/authenticate.js'
import { requireClinicContext } from '../../middleware/clinic-context.js'
import { asyncHandler } from '../../utils/async-handler.js'
import { sendSuccess } from '../../utils/response.js'
import { listNotifications, markAllRead } from './notification.service.js'

export const notificationRouter = Router()

// Every member reads only their own notices.
notificationRouter.use(authenticate, requireClinicContext)

notificationRouter.get(
  '/',
  asyncHandler(async (req, res) => {
    const data = await listNotifications(req.clinicId, req.user._id)
    return sendSuccess(res, { message: 'Notifications', data })
  }),
)

notificationRouter.post(
  '/read',
  asyncHandler(async (req, res) => {
    const data = await markAllRead(req.clinicId, req.user._id)
    return sendSuccess(res, { message: 'Notifications marked read', data })
  }),
)
