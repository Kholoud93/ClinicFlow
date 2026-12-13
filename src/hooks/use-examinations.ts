import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { examinationsApi } from '../services/examinations-api.ts'
import type { ExaminationInput } from '../types/examination.types.ts'

export function useExaminations(patientId: string) {
  return useQuery({ queryKey: ['examinations', patientId], queryFn: () => examinationsApi.list(patientId) })
}

export function useSaveExamination(patientId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, input }: { id?: string; input: ExaminationInput }) => (id ? examinationsApi.update(id, input) : examinationsApi.create(patientId, input)),
    onSuccess: () => client.invalidateQueries({ queryKey: ['examinations', patientId] }),
  })
}

export function useRemoveExamination(patientId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => examinationsApi.remove(id),
    onSuccess: () => client.invalidateQueries({ queryKey: ['examinations', patientId] }),
  })
}
