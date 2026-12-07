import { api } from '../lib/axios.ts'
import { unwrapData, type ApiEnvelope } from '../lib/api.ts'
import type { PatientFile, PatientFileUpload } from '../types/patient-file.types.ts'

export const patientFilesApi = {
  async list(patientId: string) {
    return unwrapData(await api.get<ApiEnvelope<PatientFile[]>>('/patient-files', { params: { patientId } }))
  },

  async add({ file, ...details }: PatientFileUpload) {
    const params = Object.fromEntries(Object.entries(details).filter(([, value]) => value !== ''))
    return unwrapData(await api.post<ApiEnvelope<PatientFile>>('/patient-files', file, { params, headers: { 'Content-Type': file.type }, timeout: 120_000 }))
  },

  /** The file itself, fetched with the signed-in member's token (never a public link). */
  async content(id: string) {
    const { data } = await api.get<Blob>(`/patient-files/${id}/content`, { responseType: 'blob', timeout: 120_000 })
    return data
  },

  async remove(id: string) {
    return unwrapData(await api.delete<ApiEnvelope<PatientFile>>(`/patient-files/${id}`))
  },
}
