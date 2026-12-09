import { ApiError } from '../../utils/api-error.js'
import { canReadPatient } from '../clinical-access/clinical-access.js'
import { Patient } from '../patients/patient.model.js'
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

/**
 * What the front desk should call patients about this week: casts to take off,
 * stitches to remove and operations coming up (and any of them a week overdue).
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
  if (!or.length) return []

  const entries = await ToolEntry.find({ clinicId: ctx.clinicId, $or: or }).limit(200)
  const visible = entries.filter((entry) => !ctx.scope || canReadPatient(ctx.scope, entry.patientId))
  const patients = await Patient.find({ clinicId: ctx.clinicId, _id: { $in: visible.map((entry) => entry.patientId) } })
    .select('firstName lastName phone fileNumber')
  const byId = new Map(patients.map((patient) => [patient._id.toString(), patient]))

  return visible
    .map((entry) => {
      const patient = byId.get(entry.patientId.toString())
      if (!patient) return null
      const type = entry.kind === 'cast' ? 'cast' : entry.data.status === 'done' ? 'stitches' : 'surgery'
      const date = type === 'cast' ? entry.data.removeOn : type === 'stitches' ? entry.data.stitchesOn : entry.takenOn
      return {
        id: entry._id.toString(),
        type,
        date,
        label: type === 'cast' ? entry.data.area : entry.data.name,
        time: type === 'surgery' ? entry.data.time || '' : '',
        hospital: type === 'surgery' ? entry.data.hospital || '' : '',
        patient: {
          id: patient._id.toString(),
          name: `${patient.firstName} ${patient.lastName}`.trim(),
          phone: patient.phone,
          fileNumber: patient.fileNumber ?? null,
        },
      }
    })
    .filter(Boolean)
    .sort((a, b) => a.date.localeCompare(b.date))
}
