import { ApiError } from './api-error.js'

// The first bytes each allowed image type starts with, so a renamed file is refused.
const IMAGE_TYPES = {
  'image/png': (data) => data.subarray(0, 4).toString('hex') === '89504e47',
  'image/jpeg': (data) => data[0] === 0xff && data[1] === 0xd8,
  'image/webp': (data) => data.subarray(0, 4).toString() === 'RIFF' && data.subarray(8, 12).toString() === 'WEBP',
}

/** Reads a PNG, JPEG or WebP data URL into its type and bytes, or refuses it. */
export function parseImageDataUrl(dataUrl, maxBytes, tooLargeMessage = 'The image is too large') {
  const match = /^data:(image\/(?:png|jpeg|webp));base64,([A-Za-z0-9+/=]+)$/.exec(dataUrl ?? '')
  const data = match ? Buffer.from(match[2], 'base64') : null
  if (!match || !data.length || !IMAGE_TYPES[match[1]](data)) {
    throw new ApiError(400, 'Send a PNG, JPEG or WebP image')
  }
  if (data.length > maxBytes) {
    throw new ApiError(413, tooLargeMessage)
  }
  return { contentType: match[1], data }
}

/** The address the API is reached at, so a saved image link works from the web app. */
export function publicApiBase(req, mountedAt) {
  return `${req.protocol}://${req.get('host')}${req.baseUrl.replace(new RegExp(`${mountedAt}$`), '')}`
}
