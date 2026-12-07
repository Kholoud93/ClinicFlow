import { Archive } from 'lucide-react'
import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { api } from '../../../lib/axios.ts'
import { cn } from '../../../utils/cn.ts'

/** The owner's full copy of the clinic's data, as one ZIP. */
export function DataExportSettings() {
  const { t } = useTranslation()
  const [pending, setPending] = useState(false)

  async function download() {
    setPending(true)
    try {
      const response = await api.get<Blob>('/clinics/current/export', { responseType: 'blob', timeout: 10 * 60 * 1000 })
      const name = /filename="([^"]+)"/.exec(String(response.headers['content-disposition'] ?? ''))?.[1] ?? 'eyadix-export.zip'
      const url = URL.createObjectURL(response.data)
      const link = Object.assign(document.createElement('a'), { href: url, download: name })
      document.body.append(link)
      link.click()
      link.remove()
      setTimeout(() => URL.revokeObjectURL(url), 1000)
      toast.success(t('settings.dataExport.done'))
    } catch {
      toast.error(t('common.errorMessage'))
    } finally {
      setPending(false)
    }
  }

  return (
    <section className={cn(cardClass, 'space-y-3 p-5')}>
      <h2 className="flex items-center gap-2 text-base font-semibold">
        <Archive className="h-5 w-5 text-teal-600" />
        {t('settings.dataExport.title')}
      </h2>
      <p className="text-sm text-slate-500">{t('settings.dataExport.hint')}</p>
      <p className="text-sm text-amber-700 dark:text-amber-300">{t('settings.dataExport.privacy')}</p>
      <Button disabled={pending} onClick={() => void download()}>
        {pending ? t('settings.dataExport.preparing') : t('settings.dataExport.button')}
      </Button>
    </section>
  )
}
