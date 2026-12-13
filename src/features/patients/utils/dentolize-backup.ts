import type { RecordImportRow } from '../../../types/record.types.ts'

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
