import crypto from 'node:crypto'
import http from 'node:http'

const hmac = (key, data) => crypto.createHmac('sha256', key).update(data).digest()

/**
 * Stands in for a browser's push service and the phone behind it: it gives out
 * subscriptions, decrypts what the server sends (RFC 8291, aes128gcm) and can
 * answer 410 Gone for a device that was uninstalled.
 */
export async function pushReceiver() {
  const received = []
  const gone = new Set()
  const devices = new Map()

  const server = http.createServer((req, res) => {
    const chunks = []
    req.on('data', (chunk) => chunks.push(chunk))
    req.on('end', () => {
      const name = req.url.split('/').pop()
      if (gone.has(name)) {
        res.writeHead(410).end()
        return
      }
      const device = devices.get(name)
      const body = Buffer.concat(chunks)
      received.push({ name, headers: req.headers, payload: device ? decrypt(device, body) : null })
      res.writeHead(201).end()
    })
  })
  await new Promise((resolve) => server.listen(0, '127.0.0.1', resolve))
  const base = `http://127.0.0.1:${server.address().port}`

  function decrypt(device, body) {
    const salt = body.subarray(0, 16)
    const idLength = body[20]
    const serverKey = body.subarray(21, 21 + idLength)
    const content = body.subarray(21 + idLength)
    const shared = device.ecdh.computeSecret(serverKey)
    const ikm = hmac(hmac(device.auth, shared), Buffer.concat([Buffer.from('WebPush: info\0'), device.publicKey, serverKey, Buffer.from([1])]))
    const prk = hmac(salt, ikm)
    const key = hmac(prk, Buffer.from('Content-Encoding: aes128gcm\0\x01')).subarray(0, 16)
    const nonce = hmac(prk, Buffer.from('Content-Encoding: nonce\0\x01')).subarray(0, 12)
    const decipher = crypto.createDecipheriv('aes-128-gcm', key, nonce)
    decipher.setAuthTag(content.subarray(-16))
    const plain = Buffer.concat([decipher.update(content.subarray(0, -16)), decipher.final()])
    return JSON.parse(plain.subarray(0, plain.lastIndexOf(2)).toString('utf8'))
  }

  return {
    received,
    /** A subscription as a browser hands it to the app. */
    device(name) {
      const ecdh = crypto.createECDH('prime256v1')
      const publicKey = ecdh.generateKeys()
      const auth = crypto.randomBytes(16)
      devices.set(name, { ecdh, publicKey, auth })
      return { endpoint: `${base}/push/${name}`, keys: { p256dh: publicKey.toString('base64url'), auth: auth.toString('base64url') } }
    },
    uninstall(name) {
      gone.add(name)
    },
    async waitFor(count) {
      for (let i = 0; i < 50 && received.length < count; i += 1) await new Promise((resolve) => setTimeout(resolve, 40))
      return received
    },
    close: () => new Promise((resolve) => server.close(resolve)),
  }
}
