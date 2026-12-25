import { ApiError } from '../../utils/api-error.js'
import { getPublicClinicBySlug } from '../clinics/clinic.service.js'
import { CV_MAX_BYTES, CV_TYPES, JobApplication } from './job-application.model.js'

// Checks the first bytes too, so a file can't pretend to be a PDF or a Word file.
function looksLike(contentType, data) {
  if (contentType === 'application/pdf') return data.subarray(0, 5).toString('latin1') === '%PDF-'
  if (contentType === 'application/msword') return data.subarray(0, 4).toString('hex') === 'd0cf11e0'
  return data.subarray(0, 2).toString('latin1') === 'PK'
}

export async function applyFromSite(slug, input, contentType, data) {
  const clinic = await getPublicClinicBySlug(slug)
  if (!CV_TYPES.includes(contentType) || !Buffer.isBuffer(data) || !data.length || !looksLike(contentType, data)) {
    throw new ApiError(400, 'Attach your CV as a PDF or Word file')
  }
  if (data.length > CV_MAX_BYTES) {
    throw new ApiError(413, 'The file is too large')
  }
  const application = await JobApplication.create({
    clinicId: clinic._id,
    fullName: input.fullName,
    phone: input.phone,
    email: input.email ?? '',
    position: input.position,
    message: input.message ?? '',
    fileName: input.fileName ?? '',
    contentType,
    size: data.length,
    data,
  })
  return { id: application._id.toString() }
}

export async function listApplications(clinicId) {
  const items = await JobApplication.find({ clinicId }).sort({ createdAt: -1 }).limit(500)
  return items.map((item) => item.toSafeObject())
}

async function findApplication(clinicId, applicationId, withData = false) {
  const query = JobApplication.findOne({ _id: applicationId, clinicId })
  const application = await (withData ? query.select('+data') : query)
  if (!application) {
    throw new ApiError(404, 'Application not found')
  }
  return application
}

export async function applicationCv(clinicId, applicationId) {
  const application = await findApplication(clinicId, applicationId, true)
  return { contentType: application.contentType, data: application.data, fileName: application.fileName || `${application.fullName} CV` }
}

export async function setApplicationStatus(clinicId, applicationId, status) {
  const application = await findApplication(clinicId, applicationId)
  application.status = status
  await application.save()
  return application.toSafeObject()
}

export async function removeApplication(clinicId, applicationId) {
  const application = await findApplication(clinicId, applicationId)
  await application.deleteOne()
  return application.toSafeObject()
}
