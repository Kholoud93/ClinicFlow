import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query'
import { unwrapData, type ApiEnvelope } from '../../lib/api.ts'
import { api } from '../../lib/axios.ts'

export type DemoRole = 'owner' | 'doctor' | 'receptionist'
export type DemoAccount = { role: DemoRole; email: string }
export type DemoAccounts = { accounts: DemoAccount[]; password: string | null }

const key = ['public-demo']

/** The public demo's sign-ins; empty while the demo clinic isn't built. */
export function useDemoAccounts() {
  return useQuery({
    queryKey: key,
    queryFn: async () => unwrapData(await api.get<ApiEnvelope<DemoAccounts>>('/demo/accounts')),
    staleTime: 60_000,
    retry: false,
  })
}

function useDemoChange(change: () => Promise<DemoAccounts>) {
  const queryClient = useQueryClient()
  return useMutation({
    mutationFn: change,
    onSuccess: (data) => queryClient.setQueryData(key, data),
  })
}

/** Platform admin: build the demo clinic afresh (it takes up to a minute), or remove it. */
export const useRebuildDemo = () => useDemoChange(async () => unwrapData(await api.post<ApiEnvelope<DemoAccounts>>('/platform/demo', {}, { timeout: 300_000 })))
export const useRemoveDemo = () => useDemoChange(async () => unwrapData(await api.delete<ApiEnvelope<DemoAccounts>>('/platform/demo')))
