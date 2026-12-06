import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { specialtyToolsApi } from '../services/specialty-tools-api.ts'
import type { GrowthFormValues, PhotoUpload, SpecialtyTool, ToothStatus } from '../types/specialty-tools.types.ts'
import { useCurrentClinic } from './use-clinic.ts'

/** Whether the clinic switched this tool on in settings. */
export function useSpecialtyTool(tool: SpecialtyTool) {
  return useCurrentClinic().data?.specialtyTools.includes(tool) ?? false
}

export function useDentalChart(patientId: string) {
  return useQuery({ queryKey: ['dental-chart', patientId], queryFn: () => specialtyToolsApi.dentalChart(patientId) })
}

export function useSetTooth(patientId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ tooth, ...values }: { tooth: number; status: ToothStatus | ''; note: string }) => specialtyToolsApi.setTooth(patientId, tooth, values),
    onSuccess: () => client.invalidateQueries({ queryKey: ['dental-chart', patientId] }),
  })
}

export function useClinicalPhotos(patientId: string) {
  return useQuery({ queryKey: ['clinical-photos', patientId], queryFn: () => specialtyToolsApi.photos(patientId) })
}

export function usePhotoImage(id: string) {
  // The bytes never change, so keep them for the session.
  return useQuery({ queryKey: ['clinical-photo-image', id], queryFn: () => specialtyToolsApi.photoImage(id), staleTime: Infinity, gcTime: 10 * 60_000 })
}

export function useAddPhoto() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (upload: PhotoUpload) => specialtyToolsApi.addPhoto(upload),
    onSuccess: (photo) => client.invalidateQueries({ queryKey: ['clinical-photos', photo.patientId] }),
  })
}

export function useRemovePhoto() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => specialtyToolsApi.removePhoto(id),
    onSuccess: (photo) => client.invalidateQueries({ queryKey: ['clinical-photos', photo.patientId] }),
  })
}

export function useGrowth(patientId: string) {
  return useQuery({ queryKey: ['growth', patientId], queryFn: () => specialtyToolsApi.growth(patientId) })
}

export function useAddGrowth() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (values: GrowthFormValues) => specialtyToolsApi.addGrowth(values),
    onSuccess: (entry) => client.invalidateQueries({ queryKey: ['growth', entry.patientId] }),
  })
}

export function useRemoveGrowth(patientId: string) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => specialtyToolsApi.removeGrowth(id),
    onSuccess: () => client.invalidateQueries({ queryKey: ['growth', patientId] }),
  })
}
