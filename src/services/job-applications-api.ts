import { api } from '../lib/axios.ts'
import { unwrapData, unwrapList, type ApiEnvelope } from '../lib/api.ts'
import type { ApplicationStatus, JobApplication, JobApplicationInput } from '../types/job-application.types.ts'

const WORD = 'application/vnd.openxmlformats-officedocument.wordprocessingml.document'

/** What the CV is, from its type or, when the device gives none, its name. */
export function cvType(file: File) {
  if (file.type === 'application/pdf' || file.type === 'application/msword' || file.type === WORD) return file.type
  const name = file.name.toLowerCase()
  if (name.endsWith('.pdf')) return 'application/pdf'
  if (name.endsWith('.docx')) return WORD
  if (name.endsWith('.doc')) return 'application/msword'
  return ''
}

export const jobApplicationsApi = {
  /** From the clinic's site: the CV is the body, the details go in the query string. */
  async apply(slug: string, { file, ...details }: JobApplicationInput) {
    const params = { ...Object.fromEntries(Object.entries(details).filter(([, value]) => value.trim() !== '')), fileName: file.name }
    return unwrapData(await api.post<ApiEnvelope<{ id: string }>>(`/public/clinics/${slug}/applications`, file, { params, headers: { 'Content-Type': cvType(file) }, timeout: 120_000 }))
  },

  async list() {
    return unwrapList(await api.get<ApiEnvelope<JobApplication[]>>('/job-applications'))
  },

  /** The CV itself, fetched with the signed-in member's token. */
  async cv(id: string) {
    const { data } = await api.get<Blob>(`/job-applications/${id}/cv`, { responseType: 'blob', timeout: 120_000 })
    return data
  },

  async setStatus(id: string, status: ApplicationStatus) {
    return unwrapData(await api.patch<ApiEnvelope<JobApplication>>(`/job-applications/${id}/status`, { status }))
  },

  async remove(id: string) {
    return unwrapData(await api.delete<ApiEnvelope<JobApplication>>(`/job-applications/${id}`))
  },
}
