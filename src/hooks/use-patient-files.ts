import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { patientFilesApi } from '../services/patient-files-api.ts'
import type { PatientFileUpload } from '../types/patient-file.types.ts'

export function usePatientFiles(patientId: string) {
  return useQuery({ queryKey: ['patient-files', patientId], queryFn: () => patientFilesApi.list(patientId) })
}

export function useAddPatientFile() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (upload: PatientFileUpload) => patientFilesApi.add(upload),
    onSuccess: (file) => client.invalidateQueries({ queryKey: ['patient-files', file.patientId] }),
  })
}

export function useRemovePatientFile() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => patientFilesApi.remove(id),
    onSuccess: (file) => client.invalidateQueries({ queryKey: ['patient-files', file.patientId] }),
  })
}
