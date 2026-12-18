import fs from 'node:fs'
import path from 'node:path'
import readline from 'node:readline'
import { pipeline } from 'node:stream/promises'
import { Readable } from 'node:stream'
import { fileURLToPath, pathToFileURL } from 'node:url'
import zlib from 'node:zlib'
import mongoose from 'mongoose'
import { ACCOUNT_STATUS, CLINIC_STATUS } from '../../constants/roles.js'

/**
 * Moves one clinic, with everything that belongs to it, from one database to
 * another: for giving a clinic a server of its own. The export only reads.
 *
 * The file is gzipped lines of canonical Extended JSON, so dates, ids, numbers
 * and uploaded files (patient files, logos, photos) come back exactly as they were.
 */

const { EJSON, ObjectId, Binary } = mongoose.mongo.BSON

const FORMAT = 'clinicflow-clinic-transfer'
const VERSION = 1

// Kept by userId rather than clinicId; copied for the clinic's own people only.
const USER_KEYED = ['UserPhoto']
// Not the clinic's: the platform's own log and the public demo's visit counter.
// Nor are notification sign-ups: each belongs to the old address, so staff
// turn notifications on again at the new one, which makes its own keys.
const SKIPPED = ['PlatformLog', 'DemoVisit', 'PushSubscription', 'PushKeys']

const modulesDir = path.resolve(path.dirname(fileURLToPath(import.meta.url)), '../../modules')

/** Every model in the app, so no collection is forgotten when a new one is added. */
export async function loadModels() {
  for (const dir of fs.readdirSync(modulesDir)) {
    const full = path.join(modulesDir, dir)
    if (!fs.statSync(full).isDirectory()) continue
    for (const file of fs.readdirSync(full)) {
      if (file.endsWith('.model.js')) await import(pathToFileURL(path.join(full, file)).href)
    }
  }
  return mongoose.models
}

/** The collections whose documents each carry the clinic's id. */
export async function clinicCollections() {
  const models = await loadModels()
  const scoped = []
  const other = []
  for (const [name, model] of Object.entries(models)) {
    if (SKIPPED.includes(name) || name === 'Clinic') continue
    if (model.schema.path('clinicId')) scoped.push({ name, collection: model.collection.collectionName })
    else other.push(name)
  }
  const known = ['User', 'RevokedSession', ...USER_KEYED]
  const unknown = other.filter((name) => !known.includes(name))
  if (unknown.length) {
    // A new collection without a clinicId: decide where it belongs before moving anything.
    throw new Error(`Not sure how to move: ${unknown.join(', ')}. Add them to clinic-transfer.js.`)
  }
  scoped.sort((a, b) => a.name.localeCompare(b.name))
  return { scoped, collectionOf: (name) => models[name].collection.collectionName }
}

/** Collects every ObjectId inside a document, to find the people it mentions. */
function collectIds(value, into) {
  if (value instanceof ObjectId) {
    into.add(value.toHexString())
  } else if (Array.isArray(value)) {
    for (const item of value) collectIds(item, into)
  } else if (value && typeof value === 'object' && !(value instanceof Binary) && !(value instanceof Date)) {
    for (const item of Object.values(value)) collectIds(item, into)
  }
}

export async function findClinic(db, ref) {
  const clinics = db.collection(mongoose.models.Clinic?.collection.collectionName ?? 'clinics')
  const byId = /^[0-9a-f]{24}$/i.test(ref) ? await clinics.findOne({ _id: new ObjectId(ref) }) : null
  return byId ?? clinics.findOne({ slug: ref })
}

/**
 * Writes the clinic to `file`. Reads only. Returns the counts it wrote.
 */
export async function exportClinic(db, ref, file) {
  const { scoped, collectionOf } = await clinicCollections()
  const clinic = await findClinic(db, ref)
  if (!clinic) throw new Error(`No clinic "${ref}" in this database.`)
  const clinicId = clinic._id

  const counts = {}
  const mentioned = new Set()
  const memberIds = new Set()

  async function* lines() {
    yield { format: FORMAT, version: VERSION, clinicId: clinicId.toHexString(), slug: clinic.slug, name: clinic.name, exportedAt: new Date() }
    collectIds(clinic, mentioned)
    counts.Clinic = 1
    yield { m: 'Clinic', d: clinic }

    for (const { name, collection } of scoped) {
      counts[name] = 0
      for await (const doc of db.collection(collection).find({ clinicId })) {
        collectIds(doc, mentioned)
        if (name === 'Membership' && doc.userId) memberIds.add(doc.userId.toHexString())
        counts[name] += 1
        yield { m: name, d: doc }
      }
    }

    // Members keep their sign-in. Anyone else the records mention (a former
    // member, a platform admin who helped) comes along for their name only.
    const userIds = [...mentioned].map((id) => new ObjectId(id))
    counts.User = 0
    for await (const user of db.collection(collectionOf('User')).find({ _id: { $in: userIds } })) {
      user.isPlatformAdmin = false
      if (!memberIds.has(user._id.toHexString())) user.accountStatus = ACCOUNT_STATUS.DISABLED
      counts.User += 1
      yield { m: 'User', d: user }
    }

    const members = [...memberIds].map((id) => new ObjectId(id))
    for (const name of USER_KEYED) {
      counts[name] = 0
      for await (const doc of db.collection(collectionOf(name)).find({ userId: { $in: members } })) {
        counts[name] += 1
        yield { m: name, d: doc }
      }
    }

    // Sign-ins that were logged out stay logged out. Only hashes, and only unexpired ones.
    counts.RevokedSession = 0
    for await (const doc of db.collection(collectionOf('RevokedSession')).find({ expiresAt: { $gt: new Date() } })) {
      counts.RevokedSession += 1
      yield { m: 'RevokedSession', d: doc }
    }

    yield { end: true, counts }
  }

  const text = Readable.from((async function* () {
    for await (const line of lines()) yield `${EJSON.stringify(line, { relaxed: false })}\n`
  })())
  await pipeline(text, zlib.createGzip(), fs.createWriteStream(file))
  return { clinic: { id: clinicId.toHexString(), slug: clinic.slug, name: clinic.name }, counts }
}

// Logos and profile photos are saved as full addresses of the API that took them.
const IMAGE_FIELDS = { Clinic: 'logo', User: 'photo', Doctor: 'photo' }
const IMAGE_ADDRESS = /^https?:\/\/[^?#]*?(?=\/public\/(logos|photos)\/)/

/** Points a saved image address at the new server's API instead of the old one. */
function moveImageAddress(name, doc, publicUrl) {
  const field = IMAGE_FIELDS[name]
  if (!publicUrl || !field || typeof doc[field] !== 'string') return
  doc[field] = doc[field].replace(IMAGE_ADDRESS, publicUrl.replace(/\/$/, ''))
}

/**
 * Documents come back with their exact number types (canonical), while the
 * header and the end marker are read as plain numbers.
 */
async function* readLines(file) {
  const input = fs.createReadStream(file).pipe(zlib.createGunzip())
  const reader = readline.createInterface({ input, crlfDelay: Infinity })
  for await (const line of reader) {
    if (line) yield EJSON.parse(line, { relaxed: !line.startsWith('{"m":') })
  }
}

/** Reads the file's header and trailer without importing anything. */
export async function inspectFile(file) {
  let header = null
  let trailer = null
  const seen = {}
  for await (const line of readLines(file)) {
    if (!header) header = line
    else if (line.end) trailer = line
    else seen[line.m] = (seen[line.m] ?? 0) + 1
  }
  if (header?.format !== FORMAT) throw new Error('Not a clinic transfer file.')
  if (header.version !== VERSION) throw new Error(`Made by a different version (${header.version}).`)
  if (!trailer) throw new Error('The file is cut short: no end marker. Export again.')
  for (const [name, count] of Object.entries(trailer.counts)) {
    if ((seen[name] ?? 0) !== count) throw new Error(`The file is damaged: ${name} has ${seen[name] ?? 0} of ${count}.`)
  }
  return { header, counts: trailer.counts }
}

/**
 * Loads a transfer file into `db`. Refuses a clinic that is already there
 * unless `replace`, which first removes that clinic's own documents.
 * `activate` opens the clinic again: it is suspended at the source while
 * moving, so nothing is added there after the export. `publicUrl` is the new
 * server's API address (https://clinic.example.com/api/v1), for logos and photos.
 * Returns the counts found in the database afterwards; throws if any differ.
 */
export async function importClinic(db, file, { replace = false, activate = false, publicUrl = null } = {}) {
  const { header, counts } = await inspectFile(file)
  const { scoped, collectionOf } = await clinicCollections()
  const clinicId = new ObjectId(header.clinicId)
  const clinics = db.collection(collectionOf('Clinic'))

  const existing = await clinics.findOne({ $or: [{ _id: clinicId }, { slug: header.slug }] }, { projection: { _id: 1 } })
  if (existing && !replace) {
    throw new Error(`The clinic "${header.slug}" is already in this database. Run again with --replace to overwrite it.`)
  }
  if (existing && !existing._id.equals(clinicId)) {
    throw new Error(`Another clinic already uses the address "${header.slug}" here.`)
  }
  for (const { name, collection } of scoped) {
    if (!counts[name] && counts[name] !== 0) throw new Error(`The file has no ${name} section.`)
    if (replace) await db.collection(collection).deleteMany({ clinicId })
  }
  if (replace) await clinics.deleteOne({ _id: clinicId })

  const batches = new Map()
  const ids = {}
  async function flush(name) {
    const docs = batches.get(name)
    if (!docs?.length) return
    batches.set(name, [])
    const operations = docs.map((doc) => name === 'RevokedSession'
      ? { updateOne: { filter: { tokenHash: doc.tokenHash }, update: { $setOnInsert: doc }, upsert: true } }
      : { replaceOne: { filter: { _id: doc._id }, replacement: doc, upsert: true } })
    try {
      await db.collection(collectionOf(name)).bulkWrite(operations, { ordered: true })
    } catch (error) {
      if (error.code === 11000 && name === 'User') {
        throw new Error('A user here already has the email of one of the clinic\'s staff. Import into a fresh database, before creating any accounts.', { cause: error })
      }
      throw error
    }
  }

  for await (const line of readLines(file)) {
    if (!line.m) continue
    moveImageAddress(line.m, line.d, publicUrl)
    const list = batches.get(line.m) ?? []
    list.push(line.d)
    batches.set(line.m, list)
    ;(ids[line.m] ??= []).push(line.m === 'RevokedSession' ? line.d.tokenHash : line.d._id)
    // Few at a time: a batch of uploaded files can be large.
    if (list.length >= 200) await flush(line.m)
  }
  for (const name of batches.keys()) await flush(name)
  if (activate) await clinics.updateOne({ _id: clinicId }, { $set: { status: CLINIC_STATUS.ACTIVE } })

  const found = { Clinic: await clinics.countDocuments({ _id: clinicId }) }
  for (const { name, collection } of scoped) found[name] = await db.collection(collection).countDocuments({ clinicId })
  for (const name of ['User', ...USER_KEYED]) {
    found[name] = await db.collection(collectionOf(name)).countDocuments({ _id: { $in: ids[name] ?? [] } })
  }
  found.RevokedSession = await db.collection(collectionOf('RevokedSession')).countDocuments({ tokenHash: { $in: ids.RevokedSession ?? [] } })
  // Logged-out sign-ins may expire and be cleared in the meantime; that is fine.
  const mismatched = Object.keys(found).filter((name) => name !== 'RevokedSession' && found[name] !== counts[name])
  if (mismatched.length) {
    throw new Error(`Counts differ after import: ${mismatched.map((name) => `${name} ${found[name]}/${counts[name]}`).join(', ')}`)
  }
  return { clinic: { id: header.clinicId, slug: header.slug, name: header.name }, counts: found }
}
