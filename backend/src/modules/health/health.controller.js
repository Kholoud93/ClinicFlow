import { getDatabaseStatus } from '../../config/database.js'
import { sendSuccess } from '../../utils/response.js'

export function health(_req, res) {
  const database = getDatabaseStatus()
  const connected = database === 'connected'
  return sendSuccess(res, {
    status: connected ? 200 : 503,
    message: connected ? 'Eyadix API is healthy' : 'Eyadix API is degraded',
    data: {
      status: connected ? 'ok' : 'degraded',
      database,
    },
  })
}
