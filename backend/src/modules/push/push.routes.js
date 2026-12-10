import { Router } from 'express'
import { z } from 'zod'
import { authenticate } from '../../middleware/authenticate.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import { sendSuccess } from '../../utils/response.js'
import { keepDemoAccount } from '../demo/public-demo.js'
import { publicKey, subscribe, unsubscribe } from './push.service.js'

const subscribeSchema = z.object({
  body: z.object({
    endpoint: z.string().url().max(2000),
    keys: z.object({ p256dh: z.string().min(1).max(200), auth: z.string().min(1).max(100) }),
    language: z.enum(['ar', 'en']).optional(),
  }),
})

const unsubscribeSchema = z.object({ body: z.object({ endpoint: z.string().url().max(2000) }) })

/** A member's devices that show visit notices when the app is closed. */
export const pushRouter = Router()

pushRouter.use(authenticate)

pushRouter.get('/key', asyncHandler(async (_req, res) => {
  sendSuccess(res, { message: 'Push key', data: { publicKey: await publicKey() } })
}))

// The shared demo sign-ins would deliver one visitor's notices to everyone else's phone.
pushRouter.post('/subscriptions', keepDemoAccount, validate(subscribeSchema), asyncHandler(async (req, res) => {
  sendSuccess(res, { message: 'Notifications on', data: await subscribe(req.user, req.body) })
}))

pushRouter.delete('/subscriptions', validate(unsubscribeSchema), asyncHandler(async (req, res) => {
  sendSuccess(res, { message: 'Notifications off', data: await unsubscribe(req.user, req.body.endpoint) })
}))
