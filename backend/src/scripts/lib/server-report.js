import fs from 'node:fs'
import os from 'node:os'
import path from 'node:path'

/**
 * The state of a clinic's own server, for a weekly email to whoever looks
 * after it: backups, disk, memory, the services, and recent use.
 */

const HOUR = 60 * 60 * 1000
const GB = 1024 ** 3

const size = (bytes) => (bytes >= GB ? `${(bytes / GB).toFixed(1)} GB` : `${Math.max(1, Math.round(bytes / 1024 ** 2))} MB`)
const ago = (ms) => (ms < 48 * HOUR ? `${Math.round(ms / HOUR)} ساعة` : `${Math.round(ms / (24 * HOUR))} يوم`)

function readBackups(dir) {
  let names = []
  try {
    names = fs.readdirSync(dir)
  } catch {
    return { files: [], offsite: null }
  }
  const files = names
    .filter((name) => /^clinicflow-.*\.archive\.gz$/.test(name))
    .map((name) => {
      const stat = fs.statSync(path.join(dir, name))
      return { name, size: stat.size, at: stat.mtime }
    })
    .sort((a, b) => b.at - a.at)
  let offsite = null
  try {
    const [state, at] = fs.readFileSync(path.join(dir, 'offsite-status'), 'utf8').trim().split(/\s+/)
    offsite = { ok: state === 'ok', at: new Date(at) }
  } catch {
    // No copy off the server set up.
  }
  return { files, offsite }
}

/**
 * Gathers the facts and words them. `services` is `docker compose ps` output
 * (service, state, health per line) and `rebootRequired` comes from the host.
 */
export async function serverReport({ db, backupDir, now = new Date(), services = '', rebootRequired = false, domain = '', diskWarnPercent = 80 }) {
  const problems = []
  const lines = []

  const { files, offsite } = readBackups(backupDir)
  const latest = files[0]
  if (!latest) {
    problems.push('مفيش ولا نسخة احتياطية على السيرفر.')
  } else {
    const age = now - latest.at
    if (age > 36 * HOUR) problems.push(`آخر نسخة احتياطية من ${ago(age)}. المفروض كل ليلة.`)
    if (latest.size < 1024) problems.push(`آخر نسخة احتياطية حجمها ${latest.size} بايت بس. غالبًا فاضية.`)
    lines.push(`النسخ الاحتياطية: ${files.length} نسخة، آخرها من ${ago(age)} (${size(latest.size)}).`)
  }
  if (offsite) {
    if (!offsite.ok) problems.push('آخر نسخة مااتنسختش لـ Google Drive.')
    else if (now - offsite.at > 36 * HOUR) problems.push(`آخر نسخة على Google Drive من ${ago(now - offsite.at)}.`)
    else lines.push('النسخة اللي بره السيرفر: تمام.')
  } else {
    lines.push('النسخة اللي بره السيرفر: مش متفعّلة (BACKUP_REMOTE).')
  }

  try {
    const disk = fs.statfsSync(backupDir)
    const total = disk.blocks * disk.bsize
    const free = disk.bavail * disk.bsize
    const used = Math.round(((total - free) / total) * 100)
    if (used >= diskWarnPercent) problems.push(`المساحة مليانة ${used}%. فاضل ${size(free)}.`)
    lines.push(`المساحة: مستخدم ${used}%، فاضل ${size(free)} من ${size(total)}.`)
  } catch {
    problems.push('مقدرتش أقرا مساحة السيرفر.')
  }

  const memory = Math.round((1 - os.freemem() / os.totalmem()) * 100)
  lines.push(`الذاكرة: مستخدم ${memory}% من ${size(os.totalmem())}. السيرفر شغال من ${ago(os.uptime() * 1000)}.`)
  if (rebootRequired) problems.push('Ubuntu محتاج إعادة تشغيل بعد تحديثات الأمان (sudo reboot، في وقت العيادة فيه قافلة).')

  const listed = services.split('\n').map((item) => item.trim()).filter(Boolean).map((line) => line.split(/\s+/))
  for (const [name, state, health] of listed) {
    if (state !== 'running' || (health && health !== 'healthy')) problems.push(`الخدمة ${name} حالتها ${state}${health ? ` (${health})` : ''}.`)
  }
  if (listed.length) {
    for (const name of ['mongo', 'api', 'web'].filter((item) => !listed.some(([listedName]) => listedName === item))) {
      problems.push(`الخدمة ${name} مش موجودة خالص.`)
    }
  }

  try {
    const stats = await db.stats()
    const week = new Date(now - 7 * 24 * HOUR)
    const [patients, visits, invoices] = await Promise.all([
      db.collection('patients').countDocuments(),
      db.collection('appointments').countDocuments({ createdAt: { $gte: week } }),
      db.collection('invoices').countDocuments({ createdAt: { $gte: week } }),
    ])
    lines.push(`قاعدة البيانات: ${size(stats.storageSize + (stats.indexSize ?? 0))}، فيها ${patients} مريض.`)
    lines.push(`آخر 7 أيام: ${visits} حجز جديد و${invoices} فاتورة.`)
  } catch (error) {
    problems.push(`قاعدة البيانات مش بترد: ${error.message}`)
  }

  const where = domain ? ` (${domain})` : ''
  const subject = problems.length ? `⚠️ سيرفر العيادة${where}: محتاج مراجعة` : `✅ سيرفر العيادة${where}: كله تمام`
  const text = [
    ...(problems.length ? ['محتاج مراجعة:', ...problems.map((item) => `- ${item}`), ''] : []),
    ...lines.map((item) => `- ${item}`),
  ].join('\n')
  return { subject, text, problems }
}
