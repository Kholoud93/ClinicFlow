import { Router } from 'express'
import { asyncHandler } from '../../utils/async-handler.js'
import { sendSuccess } from '../../utils/response.js'
import { publicDemoAccounts } from './public-demo.js'

/** Public: the login page lists these so visitors can try Eyadix. */
export const demoRouter = Router()

demoRouter.get('/accounts', asyncHandler(async (_req, res) => {
  sendSuccess(res, { message: 'Demo accounts', data: await publicDemoAccounts() })
}))
