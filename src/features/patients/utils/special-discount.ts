import { useTranslation } from 'react-i18next'
import type { SpecialDiscount } from '../../../types/patient.types.ts'
import { formatMoney } from '../../../utils/formatDate.ts'

/** What the standing discount takes off a bill, as the server works it out. */
export function specialDiscountAmount(discount: SpecialDiscount | undefined, subtotal: number, currency: 'EGP' | 'USD' = 'EGP') {
  if (!discount?.kind || !(discount.value > 0) || !(subtotal > 0)) return 0
  if (discount.type === 'percent') return Math.round(subtotal * Math.min(discount.value, 100)) / 100
  return currency === 'EGP' ? Math.min(discount.value, subtotal) : 0
}

/** "VIP · 25% off" or "Colleague · EGP 150 off". */
export function useSpecialDiscountLabel() {
  const { t, i18n } = useTranslation()
  return (discount: SpecialDiscount) => {
    if (!(discount.value > 0)) return t(`patients.specialDiscount.kinds.${discount.kind}`)
    const amount = discount.type === 'percent'
      ? `${new Intl.NumberFormat(i18n.language.startsWith('ar') ? 'ar-EG' : 'en').format(discount.value)}%`
      : formatMoney(discount.value, i18n.language)
    return t('patients.specialDiscount.label', { kind: t(`patients.specialDiscount.kinds.${discount.kind}`), amount })
  }
}
