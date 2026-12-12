import { sendSuccess } from '../../utils/response.js'
import { publicApiBase } from '../../utils/image-upload.js'
import * as authService from './auth.service.js'

export async function register(req, res) {
  const data = await authService.registerUser(req.body)
  return sendSuccess(res, { status: 201, message: 'Account created successfully', data })
}

export async function login(req, res) {
  const data = await authService.loginUser(req.body)
  return sendSuccess(res, { message: 'Login successful', data })
}

export async function me(req, res) {
  const data = await authService.getCurrentUser(req.user)
  return sendSuccess(res, { message: 'Current user', data })
}

export async function listMemberships(req, res) {
  const data = await authService.getCurrentUser(req.user)
  return sendSuccess(res, { message: 'Memberships retrieved', data: data.memberships })
}

export async function selectClinic(req, res) {
  const data = await authService.selectActiveClinic(req.user, req.body.clinicId)
  return sendSuccess(res, { message: 'Active clinic selected', data })
}

export async function logout(req, res) {
  await authService.endSession(req.user, req.accessSession, req.body?.endpoint)
  return sendSuccess(res, { message: 'Logged out' })
}

export async function logoutEverywhere(req, res) {
  await authService.endAllSessions(req.user)
  return sendSuccess(res, { message: 'Logged out of all devices' })
}

export async function forgotPassword(req, res) {
  await authService.requestPasswordReset(req.body)
  return sendSuccess(res, { message: 'If that email has an account, a reset link is on its way.' })
}

export async function resetPassword(req, res) {
  await authService.resetPassword(req.body)
  return sendSuccess(res, { message: 'Password updated. Please sign in.' })
}

export async function updateProfile(req, res) {
  const data = await authService.updateProfile(req.user, req.body)
  return sendSuccess(res, { message: 'Profile updated', data })
}

export async function saveProfilePhoto(req, res) {
  const data = await authService.saveProfilePhoto(req.user, req.body.dataUrl, publicApiBase(req, '/auth'))
  return sendSuccess(res, { message: 'Photo saved', data })
}

export async function removeProfilePhoto(req, res) {
  const data = await authService.removeProfilePhoto(req.user)
  return sendSuccess(res, { message: 'Photo removed', data })
}

export async function publicPhoto(req, res) {
  const photo = await authService.readProfilePhoto(req.params.userId)
  res.set('Content-Type', photo.contentType)
  res.set('Cache-Control', 'public, max-age=86400')
  // The web app is on another origin; let it show the image.
  res.set('Cross-Origin-Resource-Policy', 'cross-origin')
  res.set('X-Content-Type-Options', 'nosniff')
  res.send(photo.data)
}

export async function changePassword(req, res) {
  const data = await authService.changePassword(req.user, req.body)
  return sendSuccess(res, { message: 'Password changed', data })
}

export async function loginTwoFactor(req, res) {
  const data = await authService.completeTwoFactorLogin(req.body)
  return sendSuccess(res, { message: 'Login successful', data })
}

export async function setupTwoFactor(req, res) {
  const data = await authService.startTwoFactorSetup(req.user)
  return sendSuccess(res, { message: 'Scan the code with your authenticator app', data })
}

export async function enableTwoFactor(req, res) {
  const data = await authService.enableTwoFactor(req.user, req.body)
  return sendSuccess(res, { message: 'Two-step verification is on', data })
}

export async function disableTwoFactor(req, res) {
  const data = await authService.disableTwoFactor(req.user, req.body)
  return sendSuccess(res, { message: 'Two-step verification is off', data })
}

export async function invitations(req, res) {
  const data = await authService.listInvitations(req.user)
  return sendSuccess(res, { message: 'Invitations retrieved', data })
}

export async function acceptInvitation(req, res) {
  const data = await authService.answerInvitation(req.user, req.params.membershipId, true)
  return sendSuccess(res, { message: 'Invitation accepted', data })
}

export async function declineInvitation(req, res) {
  const data = await authService.answerInvitation(req.user, req.params.membershipId, false)
  return sendSuccess(res, { message: 'Invitation declined', data })
}
