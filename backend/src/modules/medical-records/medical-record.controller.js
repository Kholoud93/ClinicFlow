import { sendSuccess } from '../../utils/response.js'
import { audit } from '../audit-logs/audit-log.service.js'
import { clinicalScope } from '../clinical-access/clinical-access.js'
import * as medicalRecordService from './medical-record.service.js'
import { importRecords } from './record-import.service.js'

async function context(req) {
  return { clinicId: req.clinicId, user: req.user, scope: await clinicalScope(req) }
}

export async function create(req, res) {
  const data = await medicalRecordService.createRecord(await context(req), req.body)
  await audit(req, 'record.create', { entityId: data.id, patientId: data.patientId })
  return sendSuccess(res, { status: 201, message: 'Medical record created successfully', data })
}

export async function list(req, res) {
  const result = await medicalRecordService.listRecords(await context(req), req.query)
  // Every read of notes is logged, the clinic-wide list too.
  await audit(req, req.query.patientId ? 'record.list' : 'record.list-all', { patientId: req.query.patientId || null })
  return sendSuccess(res, { message: 'Medical records retrieved', data: result.items, meta: result.meta })
}

export async function getById(req, res) {
  const data = await medicalRecordService.getRecord(await context(req), req.params.recordId)
  await audit(req, 'record.view', { entityId: data.id, patientId: data.patientId })
  return sendSuccess(res, { message: 'Medical record details', data })
}

export async function remove(req, res) {
  const data = await medicalRecordService.deleteRecord(await context(req), req.params.recordId)
  await audit(req, 'record.delete', { entityId: data.id, patientId: data.patientId })
  return sendSuccess(res, { message: 'Medical record deleted', data })
}

export async function update(req, res) {
  const data = await medicalRecordService.updateRecord(await context(req), req.params.recordId, req.body)
  await audit(req, 'record.update', { entityId: data.id, patientId: data.patientId })
  return sendSuccess(res, { message: 'Medical record updated successfully', data })
}

export async function sign(req, res) {
  const data = await medicalRecordService.signRecord(await context(req), req.params.recordId)
  await audit(req, 'record.sign', { entityId: data.id, patientId: data.patientId })
  return sendSuccess(res, { message: 'Medical record signed', data })
}

export async function addAddendum(req, res) {
  const data = await medicalRecordService.addAddendum(await context(req), req.params.recordId, req.body)
  await audit(req, 'record.addendum', { entityId: data.id, patientId: data.patientId })
  return sendSuccess(res, { status: 201, message: 'Addendum added', data })
}

export async function importNotes(req, res) {
  const data = await importRecords(req, req.body)
  if (!req.body.dryRun && data.created > 0) await audit(req, 'record.import')
  return sendSuccess(res, { status: req.body.dryRun ? 200 : 201, message: req.body.dryRun ? 'Import checked' : 'Notes imported', data })
}
