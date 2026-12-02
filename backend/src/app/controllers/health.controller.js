import { getDatabaseStatus } from '../../config/database.js'

export function healthController(_req, res) {
  const database = getDatabaseStatus()
  const connected = database === 'connected'

  res.status(connected ? 200 : 503).json({
    status: connected ? 'ok' : 'degraded',
    database,
  })
}
