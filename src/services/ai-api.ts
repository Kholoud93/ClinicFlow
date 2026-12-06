import { api } from '../lib/axios.ts'
import { unwrapData, type ApiEnvelope } from '../lib/api.ts'
import type { AiAssistantStatus, VisitNoteDraft } from '../types/ai-assistant.types.ts'

export const aiApi = {
  async status() {
    return unwrapData(await api.get<ApiEnvelope<AiAssistantStatus>>('/ai'))
  },

  async visitNote(transcript: string, patientId?: string) {
    return unwrapData(
      await api.post<ApiEnvelope<{ draft: VisitNoteDraft; usage: { used: number; limit: number } }>>(
        '/ai/visit-note',
        { transcript, ...(patientId ? { patientId } : {}) },
        { timeout: 120_000 },
      ),
    )
  },
}
