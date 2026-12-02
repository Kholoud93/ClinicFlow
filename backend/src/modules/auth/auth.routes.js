import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { authenticate } from '../../middleware/authenticate.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as authController from './auth.controller.js'
import { loginSchema, registerSchema, selectClinicSchema } from './auth.validation.js'

export const authRouter = Router()

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many authentication attempts', errors: [] },
})

authRouter.post('/register', authLimiter, validate(registerSchema), asyncHandler(authController.register))
authRouter.post('/login', authLimiter, validate(loginSchema), asyncHandler(authController.login))
authRouter.get('/me', authenticate, asyncHandler(authController.me))
authRouter.get('/memberships', authenticate, asyncHandler(authController.listMemberships))
authRouter.post('/select-clinic', authenticate, validate(selectClinicSchema), asyncHandler(authController.selectClinic))
authRouter.post('/logout', authenticate, asyncHandler(authController.logout))
