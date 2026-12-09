import { api } from '../lib/axios.ts'
import { unwrapData, type ApiEnvelope } from '../lib/api.ts'
import type { EntryTool, NewToolEntry, ToolDueItem, ToolEntry, ClinicalPhoto, GrowthEntry, GrowthFormValues, GrowthRecord, PhotoUpload, ToothEntry, ToothStatus } from '../types/specialty-tools.types.ts'

export const specialtyToolsApi = {
  async dentalChart(patientId: string) {
    return unwrapData(await api.get<ApiEnvelope<ToothEntry[]>>('/specialty-tools/dental', { params: { patientId } }))
  },

  async setTooth(patientId: string, tooth: number, values: { status: ToothStatus | ''; note: string }) {
    return unwrapData(await api.put<ApiEnvelope<ToothEntry>>(`/specialty-tools/dental/${patientId}/teeth/${tooth}`, values))
  },

  async photos(patientId: string) {
    return unwrapData(await api.get<ApiEnvelope<ClinicalPhoto[]>>('/specialty-tools/photos', { params: { patientId } }))
  },

  async addPhoto({ image, ...details }: PhotoUpload) {
    const params = Object.fromEntries(Object.entries(details).filter(([, value]) => value !== ''))
    return unwrapData(
      await api.post<ApiEnvelope<ClinicalPhoto>>('/specialty-tools/photos', image, { params, headers: { 'Content-Type': image.type } }),
    )
  },

  /** The image itself, fetched with the signed-in member's token. */
  async photoImage(id: string) {
    const { data } = await api.get<Blob>(`/specialty-tools/photos/${id}/image`, { responseType: 'blob' })
    return data
  },

  async removePhoto(id: string) {
    return unwrapData(await api.delete<ApiEnvelope<ClinicalPhoto>>(`/specialty-tools/photos/${id}`))
  },

  async growth(patientId: string) {
    return unwrapData(await api.get<ApiEnvelope<GrowthRecord>>('/specialty-tools/growth', { params: { patientId } }))
  },

  async addGrowth(values: GrowthFormValues) {
    const body = {
      patientId: values.patientId,
      takenOn: values.takenOn,
      weightKg: values.weightKg,
      heightCm: values.heightCm,
      headCm: values.headCm,
      ...(values.notes.trim() ? { notes: values.notes.trim() } : {}),
    }
    return unwrapData(await api.post<ApiEnvelope<GrowthEntry>>('/specialty-tools/growth', body))
  },

  async removeGrowth(id: string) {
    return unwrapData(await api.delete<ApiEnvelope<{ id: string }>>(`/specialty-tools/growth/${id}`))
  },

  async entries(tool: EntryTool, patientId: string) {
    return unwrapData(await api.get<ApiEnvelope<ToolEntry[]>>('/specialty-tools/entries', { params: { tool, patientId } }))
  },

  async addEntry(entry: NewToolEntry) {
    return unwrapData(await api.post<ApiEnvelope<ToolEntry>>('/specialty-tools/entries', entry))
  },

  async updateEntry(id: string, values: { takenOn?: string; data: Record<string, unknown> }) {
    return unwrapData(await api.patch<ApiEnvelope<ToolEntry>>(`/specialty-tools/entries/${id}`, values))
  },

  async removeEntry(id: string) {
    return unwrapData(await api.delete<ApiEnvelope<{ id: string; patientId: string; tool: EntryTool }>>(`/specialty-tools/entries/${id}`))
  },

  async due() {
    return unwrapData(await api.get<ApiEnvelope<ToolDueItem[]>>('/specialty-tools/due'))
  },
}
