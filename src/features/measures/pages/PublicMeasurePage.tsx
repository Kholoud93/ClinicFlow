import { useState, type ReactNode } from 'react'
import { useTranslation } from 'react-i18next'
import { useParams } from 'react-router-dom'
import { LanguageSwitcher } from '../../../components/shared/LanguageSwitcher.tsx'
import { Button } from '../../../components/ui/Button.tsx'
import { usePublicMeasure, useSubmitPublicMeasure } from '../../../hooks/use-clinic.ts'
import { getApiErrorMessage } from '../../../lib/api.ts'
import { emptyAnswers, type MeasureId } from '../../../types/measure.types.ts'
import { MeasureQuestions } from '../components/MeasureQuestions.tsx'

function Shell({ clinicName, children }: { clinicName?: string; children: ReactNode }) {
  return (
    <div className="min-h-screen bg-slate-50 dark:bg-slate-950">
      <header className="border-b border-slate-200 bg-white dark:border-slate-800 dark:bg-slate-900">
        <div className="mx-auto flex max-w-2xl items-center justify-between gap-3 px-4 py-3">
          <p className="font-semibold text-slate-900 dark:text-slate-50">{clinicName}</p>
          <LanguageSwitcher />
        </div>
      </header>
      <main className="mx-auto max-w-2xl px-4 py-6">{children}</main>
    </div>
  )
}

function Notice({ title, children }: { title: string; children?: ReactNode }) {
  return (
    <section className="rounded-2xl border border-slate-200 bg-white p-6 dark:border-slate-800 dark:bg-slate-900">
      <h1 className="text-lg font-semibold">{title}</h1>
      {children ? <div className="mt-2 space-y-2 text-sm text-slate-600 dark:text-slate-300">{children}</div> : null}
    </section>
  )
}

/** The questionnaire a patient answers from a link the clinic sent them. */
export function PublicMeasurePage() {
  const { t } = useTranslation()
  const { token = '' } = useParams()
  const request = usePublicMeasure(token)
  const submit = useSubmitPublicMeasure(token)
  const [answers, setAnswers] = useState<Partial<Record<MeasureId, number[]>>>({})
  const [tried, setTried] = useState(false)
  const data = request.data
  const clinic = data?.clinic ?? submit.data?.clinic

  if (request.isLoading) {
    return <Shell><p className="text-sm text-slate-500">{t('common.loading')}</p></Shell>
  }
  if (!data) {
    return <Shell><Notice title={t('measures.public.invalidTitle')}>{t('measures.public.invalid')}</Notice></Shell>
  }

  if (submit.data) {
    return (
      <Shell clinicName={clinic?.name}>
        <Notice title={t('measures.public.thanksTitle')}>
          <p>{t('measures.public.thanks')}</p>
        </Notice>
        {submit.data.safetyConcern ? (
          <section role="alert" className="mt-4 rounded-2xl border border-rose-200 bg-rose-50 p-5 text-sm text-rose-900 dark:border-rose-900 dark:bg-rose-950/40 dark:text-rose-100">
            <h2 className="text-base font-semibold">{t('measures.public.safetyTitle')}</h2>
            <p className="mt-2">{t('measures.public.safety')}</p>
            <ul className="mt-3 space-y-1">
              {clinic?.phone ? (
                <li>
                  {t('measures.public.callClinic')}{' '}
                  <a className="font-semibold underline" href={`tel:${clinic.phone}`} dir="ltr">{clinic.phone}</a>
                </li>
              ) : null}
              <li>
                {t('measures.public.emergency')}{' '}
                <a className="font-semibold underline" href="tel:123" dir="ltr">123</a>
              </li>
            </ul>
          </section>
        ) : null}
      </Shell>
    )
  }

  if (data.status !== 'open') {
    return (
      <Shell clinicName={clinic?.name}>
        <Notice title={data.status === 'completed' ? t('measures.public.doneTitle') : t('measures.public.closedTitle')}>
          <p>{data.status === 'completed' ? t('measures.public.done') : t('measures.public.closed')}</p>
          {data.status !== 'completed' && clinic?.phone ? (
            <p>
              {t('measures.public.callClinic')}{' '}
              <a className="font-medium text-teal-700" href={`tel:${clinic.phone}`} dir="ltr">{clinic.phone}</a>
            </p>
          ) : null}
        </Notice>
      </Shell>
    )
  }

  const current = (measure: MeasureId) => answers[measure] ?? emptyAnswers(measure)
  const complete = data.measures.every((measure) => current(measure).every((value) => value >= 0))

  return (
    <Shell clinicName={clinic?.name}>
      <form
        className="space-y-6"
        noValidate
        onSubmit={(event) => {
          event.preventDefault()
          setTried(true)
          if (!complete) {
            document.querySelector('fieldset.border-rose-300')?.scrollIntoView({ behavior: 'smooth', block: 'center' })
            return
          }
          submit.mutate(Object.fromEntries(data.measures.map((measure) => [measure, current(measure)])))
        }}
      >
        <Notice title={t('measures.public.title')}>
          <p>{t('measures.public.intro')}</p>
          <p>{t('measures.public.private')}</p>
        </Notice>
        {data.measures.map((measure, index) => (
          <section key={measure} className="rounded-2xl border border-slate-200 bg-white p-5 dark:border-slate-800 dark:bg-slate-900">
            <h2 className="mb-3 text-base font-semibold">
              {data.measures.length > 1 ? `${index + 1}/${data.measures.length} · ` : ''}
              {t(`measures.${measure}.publicTitle`)}
            </h2>
            <MeasureQuestions
              measure={measure}
              answers={current(measure)}
              onChange={(next) => setAnswers((previous) => ({ ...previous, [measure]: next }))}
              showMissing={tried}
            />
          </section>
        ))}
        {tried && !complete ? <p className="text-sm text-rose-600">{t('measures.answerAll')}</p> : null}
        {submit.isError ? <p className="text-sm text-rose-600">{getApiErrorMessage(submit.error, t('common.errorMessage'))}</p> : null}
        <Button type="submit" className="w-full sm:w-auto" disabled={submit.isPending}>
          {submit.isPending ? t('common.saving') : t('measures.public.submit')}
        </Button>
      </form>
    </Shell>
  )
}
