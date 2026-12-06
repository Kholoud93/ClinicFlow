import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { aiApi } from '../services/ai-api.ts'
import { useIsClinicalRole } from './use-clinic.ts'

export function useAiAssistant() {
  const clinical = useIsClinicalRole()
  return useQuery({ queryKey: ['ai-assistant'], queryFn: () => aiApi.status(), enabled: clinical, staleTime: 60_000 })
}

export function useDraftVisitNote() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ transcript, patientId }: { transcript: string; patientId?: string }) => aiApi.visitNote(transcript, patientId),
    onSettled: () => client.invalidateQueries({ queryKey: ['ai-assistant'] }),
  })
}
