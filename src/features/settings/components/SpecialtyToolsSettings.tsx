import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useSaveSpecialtyTools } from '../../../hooks/use-clinic.ts'
import { specialtyTools, type SpecialtyTool } from '../../../types/specialty-tools.types.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { cn } from '../../../utils/cn.ts'

/** Which specialty tools (dental chart, photos, growth) show on patient files. */
export function SpecialtyToolsSettings({ initial }: { initial: SpecialtyTool[] }) {
  const { t } = useTranslation()
  const save = useSaveSpecialtyTools()
  const [value, setValue] = useState(initial)

  return (
    <section className={cn(cardClass, 'p-5')}>
      <h2 className="text-base font-semibold">{t('tools.settings.title')}</h2>
      <p className="mt-1 text-sm text-slate-500">{t('tools.settings.hint')}</p>
      <form
        className="mt-4 space-y-3"
        onSubmit={(event) => {
          event.preventDefault()
          save.mutate(value, {
            onSuccess: () => toast.success(t('tools.settings.saved')),
            onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
          })
        }}
      >
        {specialtyTools.map((tool) => (
          <label key={tool} className="flex items-start gap-3 text-sm">
            <input
              type="checkbox"
              className="mt-0.5 size-4 accent-teal-700"
              checked={value.includes(tool)}
              onChange={(event) => setValue(event.target.checked ? [...value, tool] : value.filter((item) => item !== tool))}
            />
            <span>
              <span className="font-medium">{t(`tools.settings.${tool}.name`)}</span>
              <span className="block text-slate-500">{t(`tools.settings.${tool}.about`)}</span>
            </span>
          </label>
        ))}
        <Button type="submit" disabled={save.isPending}>{t('common.save')}</Button>
      </form>
    </section>
  )
}
