import mongoose from 'mongoose'
import { clinicCollections, exportClinic, importClinic, inspectFile, loadModels } from './lib/clinic-transfer.js'

/**
 * Moves one clinic to a server of its own.
 *
 *   SOURCE_MONGODB_URI=... node src/scripts/move-clinic.js export <slug or id> <file>
 *   node src/scripts/move-clinic.js check <file>
 *   MONGODB_URI=...        node src/scripts/move-clinic.js import <file> [--replace] [--activate]
 *
 * Export only reads from the source. Import writes to MONGODB_URI, refuses a
 * clinic that is already there unless --replace, and checks every count after.
 * --activate opens the clinic on arrival (it is suspended at the source while moving).
 * Logos and photos are pointed at this server's API, from APP_URL.
 * Connection strings come from the environment so they stay out of shell history.
 */

const [command, ...args] = process.argv.slice(2)

function fail(message) {
  console.error(message)
  process.exit(1)
}

function printCounts(counts) {
  for (const [name, count] of Object.entries(counts)) {
    if (count) console.log(`  ${name.padEnd(20)} ${count}`)
  }
}

async function connect(uri) {
  if (!uri) fail(command === 'export' ? 'Set SOURCE_MONGODB_URI to the database to copy from.' : 'Set MONGODB_URI to the database to copy into.')
  await mongoose.connect(uri, { serverSelectionTimeoutMS: 10000 })
  return mongoose.connection.db
}

try {
  if (command === 'export') {
    const [ref, file] = args
    if (!ref || !file) fail('Usage: export <clinic slug or id> <file.ndjson.gz>')
    // Models only name the collections here; nothing is written to the source.
    const db = await connect(process.env.SOURCE_MONGODB_URI)
    const result = await exportClinic(db, ref, file)
    console.log(`Exported ${result.clinic.name} (${result.clinic.slug}, ${result.clinic.id}) to ${file}:`)
    printCounts(result.counts)
  } else if (command === 'check') {
    const [file] = args
    if (!file) fail('Usage: check <file.ndjson.gz>')
    const { header, counts } = await inspectFile(file)
    console.log(`${header.name} (${header.slug}), exported ${header.exportedAt.toISOString()}. File is complete:`)
    printCounts(counts)
  } else if (command === 'import') {
    const [file, ...flags] = args
    if (!file) fail('Usage: import <file.ndjson.gz> [--replace] [--activate]')
    const unknown = flags.filter((flag) => !['--replace', '--activate'].includes(flag))
    if (unknown.length) fail(`Unknown option: ${unknown.join(' ')}`)
    const db = await connect(process.env.MONGODB_URI)
    // Indexes first, so unique rules (emails, invoice numbers) hold while loading.
    const models = await loadModels()
    await clinicCollections()
    for (const model of Object.values(models)) await model.createIndexes()
    const publicUrl = process.env.APP_URL ? `${process.env.APP_URL.replace(/\/$/, '')}/api/v1` : null
    const result = await importClinic(db, file, { replace: flags.includes('--replace'), activate: flags.includes('--activate'), publicUrl })
    console.log(`Imported ${result.clinic.name} (${result.clinic.slug}). Every count matches:`)
    if (!publicUrl) console.log('APP_URL is not set: logos and photos still point at the old server.')
    printCounts(result.counts)
  } else {
    fail('Commands: export, check, import. See the top of this file.')
  }
} catch (error) {
  fail(error.message)
} finally {
  await mongoose.disconnect()
}
