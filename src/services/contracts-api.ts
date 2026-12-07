import { api } from '../lib/axios.ts'
import { unwrapData, type ApiEnvelope } from '../lib/api.ts'
import type { Claim, ClaimFilters, ClaimTotals, Contract, ContractFormValues, Coverage } from '../types/contract.types.ts'

const clean = <T extends object>(values: T) => Object.fromEntries(Object.entries(values).filter(([, value]) => value !== '' && value !== undefined))

export const contractsApi = {
  async list() {
    return unwrapData(await api.get<ApiEnvelope<Contract[]>>('/contracts'))
  },

  async save(values: ContractFormValues, id?: string) {
    const request = id ? api.patch<ApiEnvelope<Contract>>(`/contracts/${id}`, values) : api.post<ApiEnvelope<Contract>>('/contracts', values)
    return unwrapData(await request)
  },

  async remove(id: string) {
    return unwrapData(await api.delete<ApiEnvelope<{ id: string }>>(`/contracts/${id}`))
  },

  async coverage(id: string, params: { doctorId: string; serviceId: string; date: string }) {
    return unwrapData(await api.get<ApiEnvelope<Coverage>>(`/contracts/${id}/coverage`, { params }))
  },

  async claims(filters: ClaimFilters) {
    return unwrapData(await api.get<ApiEnvelope<{ items: Claim[]; totals: ClaimTotals }>>('/contracts/claims', { params: clean(filters) }))
  },

  async submit(invoiceIds: string[], submittedOn: string) {
    return unwrapData(await api.post<ApiEnvelope<unknown>>('/contracts/claims/submit', { invoiceIds, submittedOn }))
  },

  async pay(invoiceIds: string[], paidOn: string, note: string) {
    return unwrapData(await api.post<ApiEnvelope<unknown>>('/contracts/claims/pay', clean({ invoiceIds, paidOn, note })))
  },

  async reject(invoiceId: string, note: string, rejectedOn: string) {
    return unwrapData(await api.post<ApiEnvelope<unknown>>(`/contracts/claims/${invoiceId}/reject`, { note, rejectedOn }))
  },

  async reopen(invoiceId: string) {
    return unwrapData(await api.post<ApiEnvelope<unknown>>(`/contracts/claims/${invoiceId}/reopen`))
  },
}
