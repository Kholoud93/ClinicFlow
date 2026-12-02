import { createContext, useCallback, useContext } from 'react'
import { useTranslation } from 'react-i18next'
import type { ClinicType } from '../../../types/clinic-type.ts'

const BookingClinicTypeContext = createContext<ClinicType>('general')

export const BookingClinicTypeProvider = BookingClinicTypeContext.Provider

/**
 * Booking page wording for the clinic's type. A mental health clinic reads
 * `booking.mentalHealth.<key>` when that key exists (e.g. "clinician" in
 * place of "doctor"), and every clinic falls back to `booking.<key>`.
 */
export function useBookingCopy() {
  const { t, i18n } = useTranslation()
  const clinicType = useContext(BookingClinicTypeContext)
  const isMentalHealth = clinicType === 'mental-health'

  const bt = useCallback(
    (key: string, options: Record<string, unknown> = {}) => {
      if (isMentalHealth) {
        const override = `booking.mentalHealth.${key}`
        if (i18n.exists(override)) {
          return t(override, options)
        }
      }
      return t(`booking.${key}`, options)
    },
    [i18n, isMentalHealth, t],
  )

  return { bt, t, i18n, clinicType, isMentalHealth }
}
