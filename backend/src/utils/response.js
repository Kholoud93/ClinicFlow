export function sendSuccess(res, {
  status = 200,
  message = 'OK',
  data = null,
  meta,
} = {}) {
  const body = {
    success: true,
    message,
    data,
  }
  if (meta !== undefined) {
    body.meta = meta
  }
  return res.status(status).json(body)
}
