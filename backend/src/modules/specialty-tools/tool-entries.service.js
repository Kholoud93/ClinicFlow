import { ApiError } from '../../utils/api-error.js'
import { canReadPatient } from '../clinical-access/clinical-access.js'
import { Patient } from '../patients/patient.model.js'
import { PREGNANCY_MILESTONES } from './specialty-tools.constants.js'
import { ToolEntry } from './specialty-tools.model.js'
import { CHILD_KINDS, TOOL_KINDS } from './tool-entry.schemas.js'

async function readablePatient({ clinicId, scope }, patientId) {
  const patient = canReadPatient(scope, patientId) ? await Patient.findOne({ _id: patientId, clinicId }) : null
  if (!patient) {
    throw new ApiError(404, 'Patient not found')
  }
  return patient
}

/** Checks a record's fields against its tool and kind, and returns them cleaned. */
export function parseEntryData(tool, kind, data) {
  const schema = TOOL_KINDS[tool]?.[kind]
  if (!schema) {
    throw new ApiError(400, 'Unknown record type for this tool')
  }
  const result = schema.safeParse(data ?? {})
  if (!result.success) {
    throw new ApiError(400, result.error.issues[0]?.message || 'Check the values', result.error.issues.map((issue) => ({
      path: ['data', ...issue.path].join('.'),
      message: issue.message,
    })))
  }
  return result.data
}

async function findEntry(ctx, entryId) {
  const entry = await ToolEntry.findOne({ _id: entryId, clinicId: ctx.clinicId })
  if (!entry || !canReadPatient(ctx.scope, entry.patientId)) {
    throw new ApiError(404, 'Record not found')
  }
  return entry
}

export async function entryTool(clinicId, entryId) {
  const entry = await ToolEntry.findOne({ _id: entryId, clinicId }).select('tool')
  return entry?.tool ?? null
}

export async function listEntries(ctx, tool, patientId) {
  await readablePatient(ctx, patientId)
  const entries = await ToolEntry.find({ clinicId: ctx.clinicId, patientId, tool }).sort({ takenOn: 1, createdAt: 1 }).limit(1000)
  return entries.map((entry) => entry.toSafeObject())
}

export async function addEntry(ctx, input) {
  const data = parseEntryData(input.tool, input.kind, input.data)
  const patient = await readablePatient(ctx, input.patientId)
  const parentKind = CHILD_KINDS[input.tool]?.[input.kind]
  let parentId = null
  if (parentKind) {
    const parent = input.parentId
      ? await ToolEntry.findOne({ _id: input.parentId, clinicId: ctx.clinicId, patientId: patient._id, tool: input.tool, kind: parentKind })
      : null
    if (!parent) {
      throw new ApiError(400, 'Choose the record this belongs to')
    }
    parentId = parent._id
  }
  const entry = await ToolEntry.create({
    clinicId: ctx.clinicId,
    patientId: patient._id,
    tool: input.tool,
    kind: input.kind,
    takenOn: input.takenOn,
    parentId,
    data,
    recordedByName: ctx.user.fullName,
  })
  return entry.toSafeObject()
}

export async function updateEntry(ctx, entryId, input) {
  const entry = await findEntry(ctx, entryId)
  entry.data = parseEntryData(entry.tool, entry.kind, input.data)
  if (input.takenOn) entry.takenOn = input.takenOn
  entry.updatedByName = ctx.user.fullName
  entry.markModified('data')
  await entry.save()
  return entry.toSafeObject()
}

/** Removes a record, and with a pregnancy its visits too. */
export async function removeEntry(ctx, entryId) {
  const entry = await findEntry(ctx, entryId)
  await ToolEntry.deleteMany({ clinicId: ctx.clinicId, parentId: entry._id })
  await entry.deleteOne()
  return { id: entry._id.toString(), patientId: entry.patientId.toString(), tool: entry.tool }
}

function addDays(dayString, days) {
  const date = new Date(`${dayString}T12:00:00Z`)
  date.setUTCDate(date.getUTCDate() + days)
  return date.toISOString().slice(0, 10)
}

const inRange = (date, from, to) => Boolean(date) && date >= from && date <= to

/** What one entry asks the desk to remind the patient about in [from, to]: zero or more items. */
function itemsOf(entry, from, to, today) {
  const { data } = entry
  if (entry.kind === 'cast') return [{ type: 'cast', date: data.removeOn, label: data.area }]
  if (entry.kind === 'operation') {
    return data.status === 'done'
      ? [{ type: 'stitches', date: data.stitchesOn, label: data.name }]
      : [{ type: 'surgery', date: entry.takenOn, label: data.name, time: data.time || '', hospital: data.hospital || '' }]
  }
  if (entry.kind === 'contraception') return [{ type: 'contraception', date: data.changeOn, label: data.method }]
  if (entry.kind === 'pap') return [{ type: 'pap', date: data.nextOn, label: '' }]
  if (entry.kind === 'inr') return [{ type: 'inr', date: data.nextOn, label: '' }]
  if (entry.kind === 'pregnancy') {
    const rhNegative = data.bloodGroup?.endsWith('-')
    const items = PREGNANCY_MILESTONES
      .filter((item) => (!item.rhNegativeOnly || rhNegative) && !data.doneMilestones?.includes(item.key))
      .map((item) => ({ type: 'milestone', date: addDays(data.lmp, item.from * 7), label: item.key }))
      // A check whose window opens this week, or opened last week and is still not done.
      .filter((item) => inRange(item.date, from, to))
    const edd = addDays(data.lmp, 280)
    if (inRange(edd, from, to) || (edd < from && today <= addDays(data.lmp, 294))) items.push({ type: 'edd', date: edd, label: '' })
    return items
  }
  return []
}

/**
 * What the front desk should call patients about this week: casts to take off,
 * stitches to remove, operations coming up, and for obstetrics and gynecology the
 * pregnancy checks whose week has come, due dates, IUDs and implants to change and
 * Pap smears to repeat, and the next INR test for patients on blood thinners
 * (and any of them a week overdue).
 * Only for tools the clinic uses; a clinician sees their own patients only.
 */
export async function dueItems(ctx, tools, today) {
  const from = addDays(today, -7)
  const to = addDays(today, 7)
  const or = []
  if (tools.includes('body')) {
    or.push({ tool: 'body', kind: 'cast', 'data.removedOn': '', 'data.removeOn': { $gte: from, $lte: to } })
  }
  if (tools.includes('surgery')) {
    or.push({ tool: 'surgery', kind: 'operation', 'data.status': 'planned', takenOn: { $gte: today, $lte: to } })
    or.push({ tool: 'surgery', kind: 'operation', 'data.status': 'done', 'data.stitchesRemoved': false, 'data.stitchesOn': { $gte: from, $lte: to } })
  }
  if (tools.includes('pregnancy')) {
    or.push({ tool: 'pregnancy', kind: 'contraception', 'data.removedOn': '', 'data.changeOn': { $gte: from, $lte: to } })
    or.push({ tool: 'pregnancy', kind: 'pap', 'data.nextOn': { $gte: from, $lte: to } })
    // Ongoing pregnancies up to two weeks past the due date.
    or.push({ tool: 'pregnancy', kind: 'pregnancy', 'data.status': 'ongoing', 'data.lmp': { $gte: addDays(today, -294), $lte: today } })
  }
  if (tools.includes('heart')) {
    or.push({ tool: 'heart', kind: 'inr', 'data.nextOn': { $gte: from, $lte: to } })
  }
  if (!or.length) return []

  const entries = await ToolEntry.find({ clinicId: ctx.clinicId, $or: or }).limit(300)
  let visible = entries.filter((entry) => !ctx.scope || canReadPatient(ctx.scope, entry.patientId))

  // A newer Pap smear or INR reading replaces the date the older one set.
  for (const [tool, kind] of [['pregnancy', 'pap'], ['heart', 'inr']]) {
    const ids = visible.filter((entry) => entry.kind === kind).map((entry) => entry.patientId)
    if (!ids.length) continue
    const latest = new Map()
    const all = await ToolEntry.find({ clinicId: ctx.clinicId, tool, kind, patientId: { $in: ids } }).select('patientId takenOn')
    all.forEach((item) => {
      const key = item.patientId.toString()
      if (!latest.has(key) || item.takenOn > latest.get(key)) latest.set(key, item.takenOn)
    })
    visible = visible.filter((entry) => entry.kind !== kind || entry.takenOn >= latest.get(entry.patientId.toString()))
  }

  const patients = await Patient.find({ clinicId: ctx.clinicId, _id: { $in: visible.map((entry) => entry.patientId) } })
    .select('firstName lastName phone fileNumber')
  const byId = new Map(patients.map((patient) => [patient._id.toString(), patient]))

  return visible
    .flatMap((entry) => {
      const patient = byId.get(entry.patientId.toString())
      if (!patient) return []
      return itemsOf(entry, from, to, today).map((item) => ({
        id: entry._id.toString(),
        time: '',
        hospital: '',
        ...item,
        patient: {
          id: patient._id.toString(),
          name: `${patient.firstName} ${patient.lastName}`.trim(),
          phone: patient.phone,
          fileNumber: patient.fileNumber ?? null,
        },
      }))
    })
    .sort((a, b) => a.date.localeCompare(b.date))
}
