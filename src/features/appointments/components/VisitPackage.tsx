import { useTranslation } from 'react-i18next'
import { Select } from '../../../components/ui/Select.tsx'
import type { PatientPackage, SessionPackage } from '../../../types/package.types.ts'
import { formatMoney } from '../../../utils/formatDate.ts'
import { packageLeft } from '../utils/visit-package.ts'

type VisitPackageProps = {
  held?: PatientPackage
  heldPackage?: SessionPackage
  forSale: SessionPackage[]
  sellId: string
  onSell: (packageId: string) => void
}

/** On a new visit: the package the patient already has for it, or one to sell with the booking. */
export function VisitPackage({ held, heldPackage, forSale, sellId, onSell }: VisitPackageProps) {
  const { t, i18n } = useTranslation()
  if (held) {
    const remaining = packageLeft(held)
    return (
      <div className="rounded-xl border border-teal-200 bg-teal-50 px-3 py-2 text-sm text-teal-900 sm:col-span-2 dark:border-teal-900 dark:bg-teal-950/40 dark:text-teal-100">
        {t('appointments.package.fromHeld', {
          name: heldPackage?.name ?? '',
          left: held.unit === 'pulses' ? t('appointments.package.pulsesLeft', { count: remaining }) : t('appointments.package.sessionsLeft', { count: remaining }),
        })}
      </div>
    )
  }
  if (!forSale.length) return null
  return (
    <div className="sm:col-span-2">
      <Select
        label={t('appointments.package.sell')}
        value={sellId}
        options={[
          { value: '', label: t('appointments.package.none') },
          ...forSale.map((item) => ({ value: item.id, label: `${item.name} · ${formatMoney(item.price, i18n.language)}` })),
        ]}
        onChange={(event) => onSell(event.target.value)}
      />
    </div>
  )
}
