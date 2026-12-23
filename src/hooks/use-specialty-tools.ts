import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { specialtyToolsApi } from '../services/specialty-tools-api.ts'
import type { EntryTool, GrowthFormValues, NewToolEntry, PhotoUpload, SpecialtyTool, ToolEntry, ToothStatus } from '../types/specialty-tools.types.ts'
import { useCurrentClinic, useSpecialties } from './use-clinic.ts'

/** Whether the clinic switched this tool on in settings. */
export function useSpecialtyTool(tool: SpecialtyTool) {
  return useCurrentClinic().data?.specialtyTools.includes(tool) ?? false
}

// Dermatology, cosmetic and laser specialties, by name.
const AESTHETIC_NAME = /جلد|تجميل|ليزر|بشر[ةه]|derma|skin|aesthetic|cosmetic|laser/i

/**
 * An aesthetic clinic: the laser tool on, or a dermatology / cosmetic / laser specialty.
 * Its services are priced by the session with no set length.
 */
export function useAestheticClinic() {
  const laser = useSpecialtyTool('laser')
  const specialties = useSpecialties()
  return laser || (specialties.data ?? []).some((item) => !item.deleted && AESTHETIC_NAME.test(item.name))
}

/** Aesthetic clinics (without children's growth charts) ask a patient's age, not their birth date. */
export function useAgeInsteadOfBirth() {
  const growth = useSpecialtyTool('growth')
  return useAestheticClinic() && !growth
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

export function useGrowth(patientId: string, enabled = true) {
  return useQuery({ queryKey: ['growth', patientId], queryFn: () => specialtyToolsApi.growth(patientId), enabled: enabled && Boolean(patientId), retry: false })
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

export function useToolEntries<T>(tool: EntryTool, patientId: string) {
  return useQuery({
    queryKey: ['tool-entries', tool, patientId],
    queryFn: async () => (await specialtyToolsApi.entries(tool, patientId)) as ToolEntry<T>[],
  })
}

/** Saves a new record, or changes one when `id` is given. */
export function useSaveToolEntry() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ id, ...entry }: NewToolEntry & { id?: string }) =>
      id ? specialtyToolsApi.updateEntry(id, { takenOn: entry.takenOn, data: entry.data }) : specialtyToolsApi.addEntry(entry),
    onSuccess: async (entry) => {
      await client.invalidateQueries({ queryKey: ['tool-entries', entry.tool, entry.patientId] })
      await client.invalidateQueries({ queryKey: ['tools-due'] })
    },
  })
}

export function useRemoveToolEntry() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => specialtyToolsApi.removeEntry(id),
    onSuccess: async (entry) => {
      await client.invalidateQueries({ queryKey: ['tool-entries', entry.tool, entry.patientId] })
      await client.invalidateQueries({ queryKey: ['tools-due'] })
    },
  })
}

export function useToolsDue(enabled: boolean) {
  return useQuery({ queryKey: ['tools-due'], queryFn: () => specialtyToolsApi.due(), enabled })
}
