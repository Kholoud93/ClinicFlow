import { useTranslation } from 'react-i18next'
import { cardClass } from '../../../components/ui/styles.ts'
import { cn } from '../../../utils/cn.ts'

export function PatientSummary({ label, value }: { label: string; value: string }) {
  return (
    <article className={cn(cardClass, 'p-4')}>
      <p className="text-sm text-slate-500">{label}</p>
      <p dir="auto" className="mt-2 text-lg font-semibold text-slate-900 dark:text-slate-50 rtl:text-right">{value}</p>
    </article>
  )
}

export function SummaryGrid({ items }: { items: Array<{ label: string; value: string }> }) {
  const { t } = useTranslation()

  return (
    <section>
      <h2 className="mb-3 text-base font-semibold">{t('common.summary')}</h2>
      <div className="grid gap-3 sm:grid-cols-3">
        {items.map((item) => (
          <PatientSummary key={item.label} label={item.label} value={item.value} />
        ))}
      </div>
    </section>
  )
}
