import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Button } from '../../../components/ui/Button.tsx'
import { useCreateMeasureRequest } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { measureIds, measureLink, type MeasureId, type MeasureRequest } from '../../../types/measure.types.ts'
import type { Patient } from '../../../types/patient.types.ts'
import { formatTimestamp } from '../../../utils/formatDate.ts'
import { whatsappLink } from '../../../utils/whatsapp.ts'

/** Creates a single-use link the patient opens to answer at home, and shares it. */
export function SendMeasureLink({ patient, clinicName, onDone }: { patient: Patient; clinicName: string; onDone: () => void }) {
  const { t, i18n } = useTranslation()
  const create = useCreateMeasureRequest()
  const [chosen, setChosen] = useState<MeasureId[]>([...measureIds])
  const [created, setCreated] = useState<MeasureRequest | null>(null)
  const url = created?.token ? measureLink(created.token) : ''
  const message = t('measures.link.whatsappMessage', {
    name: patient.firstName,
    clinic: clinicName,
    measures: chosen.map((item) => t(`measures.${item}.name`)).join(' + '),
    url,
  })
  const whatsapp = url && patient.phone ? whatsappLink(patient.phone, message) : null

  if (created && url) {
    return (
      <div className="space-y-4">
        <p className="text-sm text-slate-600 dark:text-slate-300">
          {t('measures.link.ready', { date: formatTimestamp(created.expiresAt, i18n.language) })}
        </p>
        <input
          readOnly
          dir="ltr"
          value={url}
          aria-label={t('measures.link.url')}
          onFocus={(event) => event.currentTarget.select()}
          className="w-full rounded-xl border border-slate-300 bg-slate-50 px-3 py-2 text-sm dark:border-slate-700 dark:bg-slate-800"
        />
        <p className="text-xs text-slate-500">{t('measures.link.onlyNow')}</p>
        <div className="flex flex-wrap justify-end gap-2">
          <Button
            variant="secondary"
            onClick={() =>
              void navigator.clipboard.writeText(url).then(
                () => toast.success(t('measures.link.copied')),
                () => toast.error(t('common.errorMessage')),
              )
            }
          >
            {t('measures.link.copy')}
          </Button>
          {whatsapp ? (
            <a
              className="inline-flex items-center rounded-lg border border-emerald-600 px-4 py-2 text-sm font-medium text-emerald-700 hover:bg-emerald-50 dark:text-emerald-300 dark:hover:bg-emerald-950/40"
              href={whatsapp}
              target="_blank"
              rel="noreferrer"
            >
              {t('measures.link.whatsapp')}
            </a>
          ) : null}
          <Button onClick={onDone}>{t('measures.link.done')}</Button>
        </div>
      </div>
    )
  }

  return (
    <form
      className="space-y-4"
      onSubmit={(event) => {
        event.preventDefault()
        create.mutate(
          { patientId: patient.id, measures: chosen },
          {
            onSuccess: setCreated,
            onError: (error) => toast.error(getApiErrorMessage(error, t('common.errorMessage'))),
          },
        )
      }}
    >
      <p className="text-sm text-slate-600 dark:text-slate-300">{t('measures.link.intro')}</p>
      <fieldset className="space-y-2">
        <legend className="mb-2 text-sm font-medium">{t('measures.link.which')}</legend>
        {measureIds.map((item) => (
          <label key={item} className="flex items-center gap-3 text-sm">
            <input
              type="checkbox"
              className="size-4 accent-teal-700"
              checked={chosen.includes(item)}
              onChange={(event) => setChosen(event.target.checked ? [...chosen, item] : chosen.filter((entry) => entry !== item))}
            />
            {t(`measures.${item}.name`)} <span className="text-slate-500">· {t(`measures.${item}.about`)}</span>
          </label>
        ))}
      </fieldset>
      <div className="flex justify-end gap-2">
        <Button variant="secondary" onClick={onDone}>{t('common.cancel')}</Button>
        <Button type="submit" disabled={chosen.length === 0 || create.isPending}>{t('measures.link.create')}</Button>
      </div>
    </form>
  )
}
