import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { contractsApi } from '../services/contracts-api.ts'
import type { ClaimFilters, ContractFormValues } from '../types/contract.types.ts'

export function useContracts() {
  return useQuery({ queryKey: ['contracts'], queryFn: () => contractsApi.list() })
}

export function useSaveContract() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: ({ values, id }: { values: ContractFormValues; id?: string }) => contractsApi.save(values, id),
    onSuccess: () => client.invalidateQueries({ queryKey: ['contracts'] }),
  })
}

export function useRemoveContract() {
  const client = useQueryClient()
  return useMutation({
    mutationFn: (id: string) => contractsApi.remove(id),
    onSuccess: () => client.invalidateQueries({ queryKey: ['contracts'] }),
  })
}

/** Whether the chosen contract covers this doctor, service and day (for the booking form). */
export function useCoverage(contractId: string | null | undefined, doctorId: string, serviceId: string, date: string) {
  const enabled = Boolean(contractId && doctorId && serviceId && date)
  return useQuery({
    queryKey: ['coverage', contractId, doctorId, serviceId, date],
    queryFn: () => contractsApi.coverage(contractId as string, { doctorId, serviceId, date }),
    enabled,
  })
}

export function useClaims(filters: ClaimFilters, enabled = true) {
  return useQuery({ queryKey: ['claims', filters], queryFn: () => contractsApi.claims(filters), enabled })
}

/** Claim changes touch invoices and payments too. */
function useClaimMutation<T>(fn: (input: T) => Promise<unknown>) {
  const client = useQueryClient()
  return useMutation({
    mutationFn: fn,
    onSuccess: () => Promise.all(['claims', 'invoices', 'invoice', 'payments'].map((key) => client.invalidateQueries({ queryKey: [key] }))),
  })
}

export const useSubmitClaims = () => useClaimMutation(({ ids, date }: { ids: string[]; date: string }) => contractsApi.submit(ids, date))
export const usePayClaims = () => useClaimMutation(({ ids, date, note }: { ids: string[]; date: string; note: string }) => contractsApi.pay(ids, date, note))
export const useRejectClaim = () => useClaimMutation(({ id, note, date }: { id: string; note: string; date: string }) => contractsApi.reject(id, note, date))
export const useReopenClaim = () => useClaimMutation((id: string) => contractsApi.reopen(id))
