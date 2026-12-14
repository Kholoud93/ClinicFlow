import type { AppointmentImportRow, RecordImportRow } from '../../../types/record.types.ts'
import type { ExamImportRow, ExamSection } from '../../../types/examination.types.ts'

type Table = string[][]
type Records = Record<string, string>[]

function records(table: Table): Records {
  const [header = [], ...rows] = table
  return rows.filter((cells) => cells.some(Boolean)).map((cells) => Object.fromEntries(header.map((name, index) => [name.trim(), (cells[index] ?? '').trim()])))
}

const has = (table: Table, ...names: string[]) => names.every((name) => (table[0] ?? []).some((cell) => cell.trim() === name))

/** Whether this is the notes table of a Dentolize database backup (medicalValues.csv). */
export function isBackupNotes(table: Table) {
  return has(table, 'patientId', 'details', 'medicalItemId', 'createdById', 'createdAt')
}

/** "2025-11-05T10:02:49.000Z" -> "05/11/2025 12:02:49" in the clinic's time. */
function clinicTime(iso: string, timeZone: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return iso
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', second: '2-digit', hourCycle: 'h23' })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  )
  return `${parts.day}/${parts.month}/${parts.year} ${parts.hour}:${parts.minute}:${parts.second}`
}

/**
 * Note rows from a Dentolize backup chosen together: medicalValues.csv (the notes) with
 * patients.csv, which turns each patient code into a name and phone; users.csv,
 * medicalItems.csv and medicalGroups.csv, when chosen too, name each note's author and
 * heading ("Psychologist Sessions · session 3"). Null when patients.csv is missing.
 */
export function backupNoteRows(tables: Table[], timeZone: string): RecordImportRow[] | null {
  const notesTable = tables.find(isBackupNotes)
  const patientsTable = tables.find((table) => has(table, 'id', 'fullName') && (has(table, 'fullNumber') || has(table, 'phoneNumber')))
  if (!notesTable || !patientsTable) return null
  const notes = records(notesTable)
  const patients = new Map(records(patientsTable).map((item) => [item.id, item]))
  const items = new Map(records(tables.find((table) => has(table, 'id', 'name', 'groupId')) ?? []).map((item) => [item.id, item]))

  // users.csv and medicalGroups.csv both hold just an id and a name: told apart by whose ids they are.
  const named = tables.filter((table) => has(table, 'id', 'name') && !has(table, 'groupId')).map((table) => new Map(records(table).map((item) => [item.id, item.name])))
  const authorIds = new Set(notes.map((item) => item.createdById))
  const groupIds = new Set([...items.values()].map((item) => item.groupId))
  const overlap = (names: Map<string, string>, ids: Set<string>) => [...names.keys()].filter((id) => ids.has(id)).length
  const users = named.find((names) => overlap(names, authorIds) > 0) ?? new Map<string, string>()
  const groups = named.find((names) => names !== users && overlap(names, groupIds) > 0) ?? new Map<string, string>()

  return notes.map((note, index) => {
    const patient = patients.get(note.patientId)
    const item = items.get(note.medicalItemId)
    const heading = [item ? groups.get(item.groupId) : '', item?.name].map((part) => part?.trim()).filter(Boolean).join(' · ')
    return {
      line: index + 2,
      // Only the phone: Dentolize's internal reference number is not the file number shown on screen.
      phone: patient ? patient.fullNumber || patient.phoneNumber : '',
      patientName: patient?.fullName ?? '',
      date: clinicTime(note.createdAt, timeZone),
      author: users.get(note.createdById)?.trim() || note.createdById,
      text: (heading && note.details ? `${heading}\n${note.details}` : note.details).slice(0, 20_000),
    }
  })
}

/** Whether this is the answers table of Dentolize examinations ("الفحوصات": clinicalValues.csv). */
export function isBackupExams(table: Table) {
  return has(table, 'clinicalItemId', 'clinicalTestId', 'details', 'options')
}

// Spellings in the clinic's old examination sheet, put right so old and new examinations line up.
const SPELLING: Record<string, string> = {
  Judegment: 'Judgement',
  Consequnces: 'Consequences',
  Hypothyrodism: 'Hypothyroidism',
  Hyperthyrodism: 'Hyperthyroidism',
  hypertension: 'Hypertension',
  others: 'Others',
  age: 'Age',
  occupation: 'Occupation',
}
const spell = (value: string) => SPELLING[value.trim()] ?? value.trim()

function list(value: string): string[] {
  try {
    const parsed: unknown = JSON.parse(value || '[]')
    return Array.isArray(parsed) ? parsed.map((item) => (typeof item === 'string' ? item : item == null ? '' : String(item))) : []
  } catch {
    return []
  }
}

/**
 * Examinations from a Dentolize backup chosen together: clinicalValues.csv (the
 * answers) with clinicalTests.csv (one row per examination: patient, author,
 * when), clinicalItems.csv (the sheet's headings and their labelled parts),
 * patients.csv and users.csv. Null when a needed table is missing.
 */
export function backupExamRows(tables: Table[], timeZone: string): ExamImportRow[] | null {
  const valuesTable = tables.find(isBackupExams)
  const testsTable = tables.find((table) => has(table, 'id', 'patientId', 'createdById', 'createdAt', 'signature'))
  const itemsTable = tables.find((table) => has(table, 'id', 'name', 'type', 'groupId', 'options'))
  const patientsTable = tables.find((table) => has(table, 'id', 'fullName') && (has(table, 'fullNumber') || has(table, 'phoneNumber')))
  if (!valuesTable || !testsTable || !itemsTable || !patientsTable) return null
  const patients = new Map(records(patientsTable).map((item) => [item.id, item]))
  const items = new Map(records(itemsTable).map((item) => [item.id, item]))
  const tests = records(testsTable)
  const authorIds = new Set(tests.map((item) => item.createdById))
  const users =
    tables
      .filter((table) => has(table, 'id', 'name') && !has(table, 'groupId'))
      .map((table) => new Map(records(table).map((item) => [item.id, item.name])))
      .find((names) => [...names.keys()].some((id) => authorIds.has(id))) ?? new Map<string, string>()

  const answers = new Map<string, Records>()
  for (const value of records(valuesTable)) answers.set(value.clinicalTestId, [...(answers.get(value.clinicalTestId) ?? []), value])

  return tests.map((test, index) => {
    const patient = patients.get(test.patientId)
    const sections: ExamSection[] = (answers.get(test.id) ?? [])
      .map((value) => ({ value, item: items.get(value.clinicalItemId) }))
      .sort((a, b) => Number(a.item?.order ?? 999) - Number(b.item?.order ?? 999))
      .map(({ value, item }) => {
        const labels = item?.type === 'texts' ? list(item.options) : []
        const given = list(value.options)
        const fields = labels.map((label, at) => ({ label: spell(label).slice(0, 200), value: (given[at] ?? '').trim().slice(0, 5_000) })).filter((field) => field.label && field.value)
        // Ticked boxes or a chosen option come as a list; anything else is the text itself.
        const picked = labels.length ? '' : [...list(value.checkboxes), ...given].map((part) => part.trim()).filter(Boolean).join('، ')
        return { title: (item?.name.trim() || 'Examination').slice(0, 200), text: (value.details || picked).trim().slice(0, 20_000), fields }
      })
      .filter((section) => section.text || section.fields.length)
    return {
      line: index + 2,
      sourceId: `dentolize:${test.id}`,
      // Only the phone: Dentolize's internal reference number is not the file number shown on screen.
      phone: patient ? patient.fullNumber || patient.phoneNumber : '',
      patientName: patient?.fullName ?? '',
      date: clinicTime(test.createdAt, timeZone),
      author: users.get(test.createdById)?.trim() || test.createdById,
      sections: [...test.description ? [{ title: 'وصف الفحص', text: test.description.slice(0, 20_000), fields: [] }] : [], ...sections],
    }
  })
}

/** Whether this is the bookings table of a Dentolize backup (appointments.csv). */
export function isBackupAppointments(table: Table) {
  return has(table, 'id', 'doctorId', 'patientId', 'start', 'end', 'status')
}

/** "2026-12-20T16:30:00.000Z" -> its day and time at the clinic ("2026-12-20", "18:30"). */
function clinicSlot(iso: string, timeZone: string) {
  const date = new Date(iso)
  if (Number.isNaN(date.getTime())) return null
  const parts = Object.fromEntries(
    new Intl.DateTimeFormat('en-GB', { timeZone, year: 'numeric', month: '2-digit', day: '2-digit', hour: '2-digit', minute: '2-digit', hourCycle: 'h23' })
      .formatToParts(date)
      .map((part) => [part.type, part.value]),
  )
  return { date: `${parts.year}-${parts.month}-${parts.day}`, time: `${parts.hour}:${parts.minute}` }
}

// Bookings still to come; the rest (done, missed, cancelled) stay in the old system.
const UPCOMING = new Set(['OPEN', 'CONFIRMED'])

/**
 * Upcoming bookings from a Dentolize backup chosen together: appointments.csv with
 * patients.csv (each patient's name and phone) and users.csv (each clinician's name).
 * Only open or confirmed bookings from today on. Null when patients.csv is missing.
 */
export function backupAppointmentRows(tables: Table[], timeZone: string, today: string): AppointmentImportRow[] | null {
  const bookingsTable = tables.find(isBackupAppointments)
  const patientsTable = tables.find((table) => has(table, 'id', 'fullName') && (has(table, 'fullNumber') || has(table, 'phoneNumber')))
  if (!bookingsTable || !patientsTable) return null
  const patients = new Map(records(patientsTable).map((item) => [item.id, item]))
  const bookings = records(bookingsTable)
  const doctorIds = new Set(bookings.map((item) => item.doctorId))
  const users =
    tables
      .filter((table) => has(table, 'id', 'name') && !has(table, 'groupId'))
      .map((table) => new Map(records(table).map((item) => [item.id, item.name])))
      .find((names) => [...names.keys()].some((id) => doctorIds.has(id))) ?? new Map<string, string>()

  return bookings.flatMap((booking, index) => {
    const slot = clinicSlot(booking.start, timeZone)
    if (!slot || slot.date < today || !UPCOMING.has(booking.status.toUpperCase())) return []
    const patient = patients.get(booking.patientId)
    const minutes = Math.round((new Date(booking.end).getTime() - new Date(booking.start).getTime()) / 60_000)
    return [{
      line: index + 2,
      sourceId: `dentolize:${booking.id}`,
      // Only the phone: Dentolize's internal reference number is not the file number shown on screen.
      phone: patient ? patient.fullNumber || patient.phoneNumber : '',
      patientName: patient?.fullName ?? '',
      doctor: users.get(booking.doctorId)?.trim() || booking.doctorId,
      date: slot.date,
      startTime: slot.time,
      minutes: Number.isFinite(minutes) && minutes > 0 ? minutes : null,
      status: booking.status.toUpperCase() === 'CONFIRMED' ? 'confirmed' : 'pending',
    }]
  })
}
