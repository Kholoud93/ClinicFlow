import type { TFunction } from 'i18next'
import type { ClinicService } from '../types/catalog.types.ts'
import { formatMoney } from './formatDate.ts'

/** A service's price as shown: per pulse for pulse-priced laser, else its list price. */
export function servicePriceLabel(t: TFunction, service: Pick<ClinicService, 'price' | 'currency' | 'pricePerPulse'>, language: string): string {
  return service.pricePerPulse > 0
    ? t('services.perPulse', { price: formatMoney(service.pricePerPulse, language, service.currency) })
    : formatMoney(service.price, language, service.currency)
}
