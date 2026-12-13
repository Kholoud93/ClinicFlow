import { api } from '../lib/axios.ts'
import { unwrapData, type ApiEnvelope } from '../lib/api.ts'
import type { ExamImportRow, Examination, ExaminationInput } from '../types/examination.types.ts'
import type { RecordImportAuthor, RecordImportResult } from '../types/record.types.ts'

export const examinationsApi = {
  async list(patientId: string) {
    return unwrapData(await api.get<ApiEnvelope<Examination[]>>('/examinations', { params: { patientId } }))
  },

  async create(patientId: string, input: ExaminationInput) {
    return unwrapData(await api.post<ApiEnvelope<Examination>>('/examinations', { patientId, ...input }))
  },

  async update(id: string, input: ExaminationInput) {
    return unwrapData(await api.patch<ApiEnvelope<Examination>>(`/examinations/${id}`, input))
  },

  async remove(id: string) {
    return unwrapData(await api.delete<ApiEnvelope<Examination>>(`/examinations/${id}`))
  },

  async importRows(rows: ExamImportRow[], authors: RecordImportAuthor[], dryRun: boolean) {
    return unwrapData(await api.post<ApiEnvelope<RecordImportResult>>('/examinations/import', { rows, authors, dryRun }, { timeout: 120_000 }))
  },
}
