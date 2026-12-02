import { useState } from 'react'
import { useTranslation } from 'react-i18next'
import { toast } from 'sonner'
import { Badge } from '../../../components/ui/Badge.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { ConfirmDialog } from '../../../components/ui/ConfirmDialog.tsx'
import { Input } from '../../../components/ui/Input.tsx'
import { Select } from '../../../components/ui/Select.tsx'
import { cardClass } from '../../../components/ui/styles.ts'
import { useAddConsent, useWithdrawConsent } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { activeConsent, consentTypes, type ConsentType, type Patient, type PatientConsent } from '../../../types/patient.types.ts'
import { cn } from '../../../utils/cn.ts'
import { formatDate, todayIso } from '../../../utils/formatDate.ts'

// Staff record the date a patient signed each consent form. Withdrawn
// consents stay in the list for the record.
export function ConsentsCard({ patient }: { patient: Patient }) {
  const { t, i18n } = useTranslation()
  const add = useAddConsent()
  const withdraw = useWithdrawConsent()
  const [adding, setAdding] = useState(false)
  const [type, setType] = useState<ConsentType>('treatment')
  const [givenOn, setGivenOn] = useState(todayIso())
  const [withdrawing, setWithdrawing] = useState<PatientConsent | null>(null)
  const onError = (error: unknown) => toast.error(getApiErrorMessage(error, t('common.errorMessage')))

  function submit() {
    add.mutate(
      { patientId: patient.id, type, givenOn },
      {
        onSuccess: () => {
          toast.success(t('patients.consent.saved'))
          setAdding(false)
        },
        onError,
      },
    )
  }

  return (
    <section className={cn(cardClass, 'p-5')}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <h2 className="text-base font-semibold">{t('patients.consent.title')}</h2>
        {!adding ? <Button size="sm" variant="secondary" onClick={() => setAdding(true)}>{t('patients.consent.record')}</Button> : null}
      </div>
      <ul className="mt-3 grid gap-2 sm:grid-cols-3">
        {consentTypes.map((item) => {
          const current = activeConsent(patient, item)
          return (
            <li key={item} className="rounded-xl border border-slate-200 p-3 text-sm dark:border-slate-700">
              <p className="font-medium text-slate-800 dark:text-slate-100">{t(`patients.consent.types.${item}`)}</p>
              <div className="mt-1.5">
                {current ? (
                  <Badge tone="success">{t('patients.consent.givenOn', { date: formatDate(current.givenOn, i18n.language) })}</Badge>
                ) : (
                  <Badge tone={item === 'treatment' ? 'warning' : 'neutral'}>{t('patients.consent.missing')}</Badge>
                )}
              </div>
            </li>
          )
        })}
      </ul>

      {adding ? (
        <div className="mt-4 grid gap-3 rounded-xl border border-slate-200 p-4 sm:grid-cols-[1fr_1fr_auto] sm:items-end dark:border-slate-700">
          <Select
            label={t('patients.consent.type')}
            value={type}
            onChange={(event) => setType(event.target.value as ConsentType)}
            options={consentTypes.map((value) => ({ value, label: t(`patients.consent.types.${value}`) }))}
          />
          <Input label={t('patients.consent.signedOn')} type="date" max={todayIso()} value={givenOn} onChange={(event) => setGivenOn(event.target.value)} />
          <div className="flex gap-2">
            <Button variant="secondary" onClick={() => setAdding(false)}>{t('common.cancel')}</Button>
            <Button disabled={add.isPending || !givenOn} onClick={submit}>{add.isPending ? t('common.saving') : t('common.save')}</Button>
          </div>
        </div>
      ) : null}

      {patient.consents.length > 0 ? (
        <details className="mt-4 text-sm">
          <summary className="cursor-pointer text-slate-500">{t('patients.consent.history', { count: patient.consents.length })}</summary>
          <ul className="mt-2 divide-y divide-slate-100 dark:divide-slate-800">
            {[...patient.consents].reverse().map((item) => (
              <li key={item.id} className="flex flex-wrap items-center justify-between gap-2 py-2">
                <span>
                  <span className="font-medium">{t(`patients.consent.types.${item.type}`)}</span>
                  <span className="text-slate-500">
                    {' · '}
                    {t('patients.consent.signedLine', { date: formatDate(item.givenOn, i18n.language), name: item.recordedByName })}
                  </span>
                  {item.withdrawnAt ? (
                    <span className="ms-2 text-rose-700">
                      {t('patients.consent.withdrawnLine', { date: formatDate(item.withdrawnAt.slice(0, 10), i18n.language), name: item.withdrawnByName })}
                    </span>
                  ) : null}
                </span>
                {!item.withdrawnAt ? (
                  <Button size="sm" variant="ghost" onClick={() => setWithdrawing(item)}>{t('patients.consent.withdraw')}</Button>
                ) : null}
              </li>
            ))}
          </ul>
        </details>
      ) : null}

      <ConfirmDialog
        open={Boolean(withdrawing)}
        title={t('patients.consent.withdrawTitle')}
        message={t('patients.consent.withdrawMessage')}
        confirmLabel={t('patients.consent.withdraw')}
        cancelLabel={t('common.cancel')}
        onCancel={() => setWithdrawing(null)}
        onConfirm={() => {
          if (!withdrawing) return
          withdraw.mutate(
            { patientId: patient.id, consentId: withdrawing.id },
            {
              onSuccess: () => {
                toast.success(t('patients.consent.withdrawn'))
                setWithdrawing(null)
              },
              onError: (error) => {
                setWithdrawing(null)
                onError(error)
              },
            },
          )
        }}
      />
    </section>
  )
}
