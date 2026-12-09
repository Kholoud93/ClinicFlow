import { useTranslation } from 'react-i18next'
import { PageHeader } from '../../../components/common/PageHeader.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { cn } from '../../../utils/cn.ts'
import { ClinicLog } from '../components/ClinicLog.tsx'

export function ActivityLogPage() {
  const { t } = useTranslation()
  return (
    <div className="space-y-6">
      <PageHeader title={t('admin.logTitle')} description={t('admin.logDescription')} />
      <section className={cn(cardClass, 'p-5')}>
        <ClinicLog />
      </section>
    </div>
  )
}
