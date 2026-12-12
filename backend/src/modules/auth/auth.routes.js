import { Router } from 'express'
import rateLimit from 'express-rate-limit'
import { env } from '../../config/env.js'
import { authenticate } from '../../middleware/authenticate.js'
import { validate } from '../../middleware/validate.js'
import { asyncHandler } from '../../utils/async-handler.js'
import * as authController from './auth.controller.js'
import {
  changePasswordSchema,
  disableTwoFactorSchema,
  forgotPasswordSchema,
  invitationSchema,
  loginSchema,
  logoutSchema,
  registerSchema,
  resetPasswordSchema,
  selectClinicSchema,
  twoFactorCodeSchema,
  twoFactorLoginSchema,
  updateProfileSchema,
  profilePhotoSchema,
} from './auth.validation.js'
import { keepDemoAccount, reserveDemoNames } from '../demo/public-demo.js'

export const authRouter = Router()

const authLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 30,
  // The API test suite signs in more than 30 times from one address.
  skip: () => env.nodeEnv === 'test',
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many authentication attempts', errors: [] },
})

const resetLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many password reset attempts', errors: [] },
})

const changePasswordLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many password change attempts', errors: [] },
})

const twoFactorLimiter = rateLimit({
  windowMs: 15 * 60 * 1000,
  max: 10,
  skip: () => env.nodeEnv === 'test',
  standardHeaders: true,
  legacyHeaders: false,
  message: { success: false, message: 'Too many attempts', errors: [] },
})

authRouter.post('/register', authLimiter, reserveDemoNames, validate(registerSchema), asyncHandler(authController.register))
authRouter.post('/login', authLimiter, validate(loginSchema), asyncHandler(authController.login))
authRouter.post('/login/two-factor', authLimiter, validate(twoFactorLoginSchema), asyncHandler(authController.loginTwoFactor))
authRouter.post('/two-factor/setup', twoFactorLimiter, authenticate, keepDemoAccount, asyncHandler(authController.setupTwoFactor))
authRouter.post('/two-factor/enable', twoFactorLimiter, authenticate, keepDemoAccount, validate(twoFactorCodeSchema), asyncHandler(authController.enableTwoFactor))
authRouter.post('/two-factor/disable', twoFactorLimiter, authenticate, keepDemoAccount, validate(disableTwoFactorSchema), asyncHandler(authController.disableTwoFactor))
authRouter.post('/forgot-password', resetLimiter, validate(forgotPasswordSchema), asyncHandler(authController.forgotPassword))
authRouter.post('/reset-password', resetLimiter, validate(resetPasswordSchema), asyncHandler(authController.resetPassword))
authRouter.get('/me', authenticate, asyncHandler(authController.me))
authRouter.patch('/me', authenticate, keepDemoAccount, validate(updateProfileSchema), asyncHandler(authController.updateProfile))
authRouter.put('/me/photo', authenticate, keepDemoAccount, validate(profilePhotoSchema), asyncHandler(authController.saveProfilePhoto))
authRouter.delete('/me/photo', authenticate, keepDemoAccount, asyncHandler(authController.removeProfilePhoto))
authRouter.post('/change-password', changePasswordLimiter, authenticate, keepDemoAccount, validate(changePasswordSchema), asyncHandler(authController.changePassword))
authRouter.get('/memberships', authenticate, asyncHandler(authController.listMemberships))
authRouter.get('/invitations', authenticate, asyncHandler(authController.invitations))
authRouter.post('/invitations/:membershipId/accept', authenticate, keepDemoAccount, validate(invitationSchema), asyncHandler(authController.acceptInvitation))
authRouter.post('/invitations/:membershipId/decline', authenticate, keepDemoAccount, validate(invitationSchema), asyncHandler(authController.declineInvitation))
authRouter.post('/select-clinic', authenticate, validate(selectClinicSchema), asyncHandler(authController.selectClinic))
authRouter.post('/logout', authenticate, validate(logoutSchema), asyncHandler(authController.logout))
authRouter.post('/logout-all', authenticate, keepDemoAccount, asyncHandler(authController.logoutEverywhere))

// Profile photos are public: the booking page shows clinicians' photos.
export const publicPhotoRouter = Router()
publicPhotoRouter.get('/:userId', asyncHandler(authController.publicPhoto))
