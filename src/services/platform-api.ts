import { api } from '../lib/axios.ts'
import type { ApiEnvelope } from '../lib/api.ts'
import type { ClinicStatus } from '../types/clinic.types.ts'
import type {
  CollectionsOverview,
  LedgerTotals,
  PaymentChange,
  PaymentMethod,
  PlatformClinicDetails,
  PlatformClinicFormValues,
  PlatformClinicsResponse,
  PlatformLogEntry,
  PlatformStats,
} from '../types/platform.types.ts'


function normalizeOptionalUrl(value: string) {
  const trimmed = value.trim()
  if (!trimmed) {
    return ''
  }
  if (!/^https?:\/\//i.test(trimmed)) {
    return `https://${trimmed}`
  }
  return trimmed
}

function mapFormToPayload(values: PlatformClinicFormValues, includeOwner: boolean) {
  const specialties = [...values.specialties]
  const custom = values.customSpecialty.trim()
  if (custom && !specialties.some((item) => item.name.toLowerCase() === custom.toLowerCase())) {
    specialties.push({ name: custom, department: values.customSpecialtyDepartment })
  }

  const payload: Record<string, unknown> = {
    name: values.name.trim(),
    slug: values.slug.trim().toLowerCase(),
    description: values.description.trim(),
    phone: values.phone.trim(),
    email: values.email.trim().toLowerCase(),
    website: normalizeOptionalUrl(values.website),
    country: 'Egypt',
    timezone: 'Africa/Cairo',
    city: values.city.trim(),
    area: values.area.trim(),
    address: values.address.trim(),
    buildingNumber: values.buildingNumber.trim(),
    mapsUrl: normalizeOptionalUrl(values.mapsUrl),
    specialties,
    workingHours: values.workingHours.map((item) => ({
      ...item,
      start: item.start.slice(0, 5),
      end: item.end.slice(0, 5),
    })),
    plan: values.plan,
    annualFee: Number(values.annualFee) || 0,
    subscriptionDiscount: {
      mode: values.discount.mode,
      percent: values.discount.mode.endsWith('percent') ? Number(values.discount.percent) || 0 : 0,
      firstPrice: values.discount.mode === 'first-price' ? Number(values.discount.firstPrice) || 0 : 0,
    },
    subscriptionStatus: values.subscriptionStatus,
    subscriptionStartsAt: values.subscriptionStartsAt || undefined,
    subscriptionEndsAt: values.subscriptionEndsAt || null,
    status: values.status,
    type: values.type,
    structure: values.structure,
  }

  if (includeOwner) {
    payload.owner = values.reuseExistingOwner
      ? {
          email: values.ownerEmail.trim().toLowerCase(),
          reuseExisting: true,
        }
      : {
          fullName: values.ownerFullName.trim(),
          email: values.ownerEmail.trim().toLowerCase(),
          phone: values.ownerPhone.trim(),
          password: values.ownerPassword,
        }
  }

  return payload
}

export type LoginSession = {
  token: string
  user: {
    id: string
    fullName: string
    email: string
    phone: string
    isPlatformAdmin: boolean
    photo?: string
  }
  memberships: Array<{ clinic: { id: string } }>
  /** Clinics that added this existing account and wait for it to accept. */
  invitations?: Invitation[]
}

export type Invitation = { id: string; role: string; clinic: { id: string; name: string } }

/** Either a session, or a challenge to finish with an authenticator code. */
export type LoginResult = LoginSession | { twoFactorRequired: true; challengeToken: string }

export const platformApi = {
  async login(email: string, password: string) {
    const { data } = await api.post<ApiEnvelope<LoginResult>>('/auth/login', { email, password })
    return data.data
  },

  /** Accepts or declines a clinic's invitation, with the token from the sign-in that just happened. */
  async answerInvitation(token: string, id: string, accept: boolean) {
    await api.post(`/auth/invitations/${id}/${accept ? 'accept' : 'decline'}`, {}, { headers: { Authorization: `Bearer ${token}` } })
  },

  async loginTwoFactor(challengeToken: string, code: string) {
    const { data } = await api.post<ApiEnvelope<LoginSession>>('/auth/login/two-factor', { challengeToken, code })
    return data.data
  },

  async stats() {
    const { data } = await api.get<ApiEnvelope<PlatformStats>>('/platform/stats')
    return data.data
  },

  async listClinics(params: {
    page?: number
    limit?: number
    search?: string
    status?: string
    subscriptionStatus?: string
    due?: string
  }) {
    const { data } = await api.get<ApiEnvelope<PlatformClinicsResponse['items']>>('/platform/clinics', {
      params: {
        page: params.page ?? 1,
        limit: params.limit ?? 10,
        search: params.search || undefined,
        status: params.status && params.status !== 'all' ? params.status : undefined,
        subscriptionStatus:
          params.subscriptionStatus && params.subscriptionStatus !== 'all'
            ? params.subscriptionStatus
            : undefined,
        due: params.due && params.due !== 'all' ? params.due : undefined,
      },
    })
    return {
      items: data.data,
      page: data.meta?.page ?? 1,
      limit: data.meta?.limit ?? 10,
      total: data.meta?.total ?? data.data.length,
      totalPages: data.meta?.totalPages ?? 1,
    } satisfies PlatformClinicsResponse
  },

  async getClinic(id: string) {
    const { data } = await api.get<ApiEnvelope<PlatformClinicDetails>>(`/platform/clinics/${id}`)
    return data.data
  },

  async createClinic(values: PlatformClinicFormValues) {
    const { data } = await api.post<ApiEnvelope<PlatformClinicDetails>>('/platform/clinics', mapFormToPayload(values, true))
    if (values.logoUpload) {
      // The clinic exists by now; a failed logo upload can be retried from the edit page.
      await platformApi.saveLogo(data.data.clinic.id, values.logoUpload).catch(() => undefined)
    }
    return data.data
  },

  async updateClinic(id: string, values: PlatformClinicFormValues) {
    const { data } = await api.patch<ApiEnvelope<PlatformClinicDetails>>(
      `/platform/clinics/${id}`,
      mapFormToPayload(values, false),
    )
    if (values.logoUpload !== undefined) {
      await platformApi.saveLogo(id, values.logoUpload)
    }
    return data.data
  },

  async renew(id: string, body: { amountDue?: number; amount?: number; method?: PaymentMethod; paidAt?: string; note?: string }) {
    const { data } = await api.post<ApiEnvelope<{ subscriptionEndsAt: string }>>(`/platform/clinics/${id}/renew`, body)
    return data.data
  },

  async collect(id: string, body: { amount: number; method?: PaymentMethod; paidAt?: string; note?: string }) {
    const { data } = await api.post<ApiEnvelope<LedgerTotals>>(`/platform/clinics/${id}/collections`, body)
    return data.data
  },

  async updatePayment(id: string, paymentId: string, body: PaymentChange) {
    const { data } = await api.patch<ApiEnvelope<LedgerTotals>>(`/platform/clinics/${id}/payments/${paymentId}`, body)
    return data.data
  },

  async removePayment(id: string, paymentId: string) {
    const { data } = await api.delete<ApiEnvelope<LedgerTotals>>(`/platform/clinics/${id}/payments/${paymentId}`)
    return data.data
  },

  async collections() {
    const { data } = await api.get<ApiEnvelope<CollectionsOverview>>('/platform/collections')
    return data.data
  },

  async saveNotes(id: string, notes: string) {
    await api.put(`/platform/clinics/${id}/notes`, { notes })
  },

  async resetOwnerPassword(id: string, password: string) {
    const { data } = await api.post<ApiEnvelope<{ email: string }>>(`/platform/clinics/${id}/owner-password`, { password })
    return data.data
  },

  async changeOwnerEmail(id: string, email: string) {
    const { data } = await api.post<ApiEnvelope<{ email: string }>>(`/platform/clinics/${id}/owner-email`, { email })
    return data.data
  },

  async saveLogo(id: string, dataUrl: string | null) {
    if (dataUrl) {
      await api.put(`/platform/clinics/${id}/logo`, { dataUrl })
    } else {
      await api.delete(`/platform/clinics/${id}/logo`)
    }
  },

  async logs(params: { page?: number; clinicId?: string }) {
    const { data } = await api.get<ApiEnvelope<PlatformLogEntry[]>>('/platform/logs', {
      params: { page: params.page ?? 1, limit: 20, clinicId: params.clinicId || undefined },
    })
    return { items: data.data, totalPages: data.meta?.totalPages ?? 1 }
  },

  async setStatus(id: string, status: ClinicStatus) {
    const { data } = await api.patch<ApiEnvelope<PlatformClinicDetails>>(`/platform/clinics/${id}/status`, { status })
    return data.data
  },
}

const arabicToLatin: Record<string, string> = {
  ا: 'a', أ: 'a', إ: 'i', آ: 'a', ب: 'b', ت: 't', ث: 'th', ج: 'j', ح: 'h', خ: 'kh',
  د: 'd', ذ: 'z', ر: 'r', ز: 'z', س: 's', ش: 'sh', ص: 's', ض: 'd', ط: 't', ظ: 'z',
  ع: 'a', غ: 'gh', ف: 'f', ق: 'q', ك: 'k', ل: 'l', م: 'm', ن: 'n', ه: 'h', و: 'w',
  ي: 'y', ى: 'a', ة: 'a', ئ: 'y', ؤ: 'w', ء: '',
}

export function suggestClinicSlug(name: string) {
  const transliterated = name
    .trim()
    .toLowerCase()
    .split('')
    .map((char) => arabicToLatin[char] ?? char)
    .join('')
  const slug = transliterated
    .replace(/[^a-z0-9]+/g, '-')
    .replace(/^-+|-+$/g, '')
    .slice(0, 80)
  if (slug.length >= 2) {
    return slug
  }
  return `clinic-${Date.now().toString().slice(-6)}`
}


export function defaultClinicWorkingHours() {
  return Array.from({ length: 7 }, (_, day) => ({
    day: day as 0 | 1 | 2 | 3 | 4 | 5 | 6,
    enabled: day >= 0 && day <= 4,
    start: '09:00',
    end: '17:00',
  }))
}
